import { Array, HashSet, Match, Option, pipe } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../shared/member-name.ts';
import { resolveVariable } from '../shared/scope.ts';
import { unwrapTypedExpression } from '../shared/typed-wrappers.ts';
import { constInitializer, isReassigned } from '../shared/variable-bindings.ts';

/**
 * The value a parameterless arrow function returns, or `none` for an empty body.
 */
type Returned = Option.Option<ESTree.Expression>;

/**
 * What a function body that is one statement returns: `none` when it is another shape, `some(none)` for a bare `return`.
 */
const returnedByStatement = (statement: ESTree.Directive | ESTree.Statement): Option.Option<Returned> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.some(Option.fromNullishOr(argument));
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * What a block body returns: `none` for a body that does more than return, `some(none)` for an empty one or a bare `return`.
 */
const returnedByBlock = (body: ESTree.FunctionBody): Option.Option<Returned> => {
  if (Array.isReadonlyArrayEmpty(body.body)) {
    return Option.some(Option.none());
  }

  return pipe(
    Array.head(body.body),
    Option.filter(() => {
      return body.body.length === 1;
    }),
    Option.flatMap(returnedByStatement),
  );
};

/**
 * What a parameterless, synchronous arrow function returns: `none` for an arrow that does more than return a value.
 */
const returnedBy = (node: ESTree.ArrowFunctionExpression): Option.Option<Returned> => {
  if (node.params.length > 0 || node.async) {
    return Option.none();
  }

  return Match.value(node.body).pipe(
    Match.discriminator('type')('BlockStatement', returnedByBlock),
    Match.orElse((expression) => {
      return Option.some(Option.some(expression));
    }),
  );
};

/**
 * Whether an identifier is a binding that never changes and exists when the arrow function is made: a parameter, or a
 * `const` declared before the arrow function that is not part of its own initializer.
 */
const isSettledBinding = (context: Context, arrow: ESTree.ArrowFunctionExpression, identifier: ESTree.IdentifierReference): boolean => {
  return Option.exists(resolveVariable(context.sourceCode, identifier), (variable) => {
    if (isReassigned(variable)) {
      return false;
    }

    return Array.some(variable.defs, (definition) => {
      return definition.type === 'Parameter' || (Option.isSome(constInitializer(variable)) && definition.node.range[1] <= arrow.range[0]);
    });
  });
};

/**
 * The members whose function argument exists to make a fresh value each time it runs (`Effect.sync(() => [])`,
 * `Array.makeBy(n, () => [])`), where one shared `[]` or `{}` would be mutated by every user of it.
 */
const FRESH_VALUE_MEMBERS = HashSet.make('makeBy', 'suspend', 'sync', 'syncUnsafe');

/**
 * Whether an arrow function is an argument of a call that runs it to make a fresh value each time.
 */
const makesFreshValues = (arrow: ESTree.ArrowFunctionExpression): boolean => {
  const { parent } = arrow;

  return (
    parent.type === 'CallExpression' &&
    parent.callee.type === 'MemberExpression' &&
    Option.exists(memberName(parent.callee), (name) => {
      return HashSet.has(FRESH_VALUE_MEMBERS, name);
    })
  );
};

/**
 * A literal expression: a boolean, `null`, a number, a string, a bigint or a regular expression.
 */
type LiteralExpression = Extract<
  ESTree.Expression,
  {
    readonly type: 'Literal';
  }
>;

/**
 * The helper that replaces an arrow function returning an array or object without members, unless a shared one would
 * be mutated.
 */
const helperForEmpty = (arrow: ESTree.ArrowFunctionExpression, members: readonly unknown[], helper: string): Option.Option<string> => {
  return Option.liftPredicate(helper, () => {
    return Array.isReadonlyArrayEmpty(members) && !makesFreshValues(arrow);
  });
};

/**
 * The helper that replaces an arrow function returning this literal: `none` for a regular expression, which keeps its
 * `lastIndex` state.
 */
const helperForLiteral = (literal: LiteralExpression): Option.Option<string> => {
  return Match.value(literal.value).pipe(
    Match.when(true, () => {
      return Option.some('Function.constTrue');
    }),
    Match.when(false, () => {
      return Option.some('Function.constFalse');
    }),
    Match.when(null, () => {
      return Option.some('Function.constNull');
    }),
    Match.orElse(() => {
      return Option.liftPredicate('Function.constant(value)', () => {
        return !('regex' in literal);
      });
    }),
  );
};

/**
 * The helper that replaces an arrow function returning this identifier: `undefined` of the global scope, or a binding
 * that never changes.
 */
const helperForIdentifier = (context: Context, arrow: ESTree.ArrowFunctionExpression, identifier: ESTree.IdentifierReference): Option.Option<string> => {
  const isGlobal = !Option.exists(resolveVariable(context.sourceCode, identifier), ({ defs }) => {
    return defs.length > 0;
  });

  if (identifier.name === 'undefined' && isGlobal) {
    return Option.some('Function.constUndefined');
  }

  return Option.liftPredicate('Function.constant(value)', () => {
    return isSettledBinding(context, arrow, identifier);
  });
};

/**
 * The helper that replaces an arrow function returning this expression, or `none` when the value is none a constant
 * can stand in for: a call, an object or array with content, or a binding that can still change.
 */
const helperFor = (context: Context, arrow: ESTree.ArrowFunctionExpression, expression: ESTree.Expression): Option.Option<string> => {
  return Match.value(unwrapTypedExpression(expression)).pipe(
    Match.discriminator('type')('Literal', helperForLiteral),
    Match.discriminator('type')('TemplateLiteral', ({ expressions }) => {
      return Option.liftPredicate('Function.constant(value)', () => {
        return Array.isReadonlyArrayEmpty(expressions);
      });
    }),
    Match.discriminator('type')('UnaryExpression', ({ argument, operator }) => {
      return Option.liftPredicate('Function.constUndefined', () => {
        return operator === 'void' && argument.type === 'Literal' && argument.value === 0;
      });
    }),
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return helperForEmpty(arrow, elements, 'Function.constant([])');
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return helperForEmpty(arrow, properties, 'Function.constant({})');
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return helperForIdentifier(context, arrow, identifier);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Requires `Function.constant` or one of the `Function.const*` helpers for a parameterless arrow function that only
 * returns a literal, `undefined`, an empty array or object, or a binding that does not change.
 */
export const preferFunctionConstant = defineRule({
  create: (context) => {
    return {
      ArrowFunctionExpression: (node) => {
        const returned = returnedBy(node);

        if (Option.isNone(returned)) {
          return;
        }

        const helper = Option.match(returned.value, {
          onNone: () => {
            return Option.some('Function.constVoid');
          },
          onSome: (expression) => {
            return helperFor(context, node, expression);
          },
        });

        if (Option.isNone(helper)) {
          return;
        }

        context.report({
          data: {
            helper: helper.value,
          },
          messageId: 'useConstant',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Function.constant` or a `Function.const*` helper for a parameterless arrow function that only returns a constant.',
    },
    messages: {
      useConstant: 'This arrow function only returns a constant. Use `{{helper}}` from `effect`.',
    },
    type: 'suggestion',
  },
});
