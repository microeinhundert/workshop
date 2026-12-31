import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { constInitializer } from '../../shared/lib/const-initializers.ts';
import { functionConstantFix, type Reported } from '../../shared/lib/effect/function-constant-fix.ts';
import { isSwallowingHandler } from '../../shared/lib/effect/swallowed-file-system-calls.ts';
import type { FunctionLike, LiteralNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, packageReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { unwrapTypedExpression } from '../../shared/lib/typed-wrappers.ts';
import { isReassigned } from '../../shared/lib/variable-bindings.ts';

/**
 * The value a parameterless function returns, or `none` for an empty body.
 */
type Returned = Option.Option<ESTree.Expression>;

/**
 * What a function body that is one statement returns: `none`
 * when it is another shape, `some(none)` for a bare `return`.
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
 * What a block body returns: `none` for a body that does more
 * than return, `some(none)` for an empty one or a bare `return`.
 */
const returnedByBlock = (body: ESTree.FunctionBody): Option.Option<Returned> => {
  if (Array.isReadonlyArrayEmpty(body.body)) {
    return Option.some(Option.none());
  }

  return pipe(
    Array.head(body.body),
    Option.filter(() => {
      return Predicate.isTupleOf(body.body, 1);
    }),
    Option.flatMap(returnedByStatement),
  );
};

/**
 * What a parameterless arrow function's body returns: its expression, or what its block returns.
 */
const returnedByArrow = (node: ESTree.ArrowFunctionExpression): Option.Option<Returned> => {
  return Match.value(node.body).pipe(
    Match.discriminator('type')('BlockStatement', returnedByBlock),
    Match.orElse((expression) => {
      return Option.some(Option.some(expression));
    }),
  );
};

/**
 * Whether a function expression is the value of a method, getter or
 * setter, which is called on its object rather than passed as a value.
 */
const isMethodValue = (node: ESTree.Function): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('MethodDefinition', Function.constTrue),
    Match.discriminator('type')('Property', ({ kind, method }) => {
      return method || kind !== 'init';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * What a function expression's body returns: `none` for a generator, which returns an iterator, or a method.
 */
const returnedByFunction = (node: ESTree.Function): Option.Option<Returned> => {
  if (node.generator || isMethodValue(node)) {
    return Option.none();
  }

  return pipe(Option.fromNullishOr(node.body), Option.flatMap(returnedByBlock));
};

/**
 * What a parameterless, synchronous arrow function or function expression
 * returns: `none` for a function that does more than return a value.
 */
const returnedBy = (node: FunctionLike): Option.Option<Returned> => {
  if (node.params.length > 0 || node.async) {
    return Option.none();
  }

  return Match.value(node).pipe(Match.discriminator('type')('ArrowFunctionExpression', returnedByArrow), Match.orElse(returnedByFunction));
};

/**
 * Whether a variable is a `const` whose declaration ends before the arrow function starts.
 */
const isConstBefore = (variable: Variable, declarationEnd: number, arrow: FunctionLike): boolean => {
  return Option.isSome(constInitializer(variable)) && declarationEnd <= arrow.range[0];
};

/**
 * Whether an identifier is a binding that never changes and exists when the arrow function is made: a parameter, or a
 * `const` declared before the arrow function that is not part of its own initializer.
 */
const isSettledBinding = (references: References, arrow: FunctionLike, identifier: ESTree.IdentifierReference): boolean => {
  return Option.exists(resolveVariable(references.sourceCode, identifier), (variable) => {
    if (isReassigned(variable)) {
      return false;
    }

    return Array.some(variable.defs, (definition) => {
      return definition.type === 'Parameter' || isConstBefore(variable, definition.node.range[1], arrow);
    });
  });
};

/**
 * The functions of `effect` that run their function argument to make a fresh value each time (`Effect.sync(() => [])`,
 * `Array.makeBy(n, () => [])`), where one shared `[]` or `{}` would be mutated by every user of it. The generated
 * helper tables list only `dual` helpers, which these are not, so the list is written out.
 */
const FRESH_VALUE_FUNCTIONS: readonly string[] = [
  'Array.makeBy',
  'Channel.suspend',
  'Channel.sync',
  'Chunk.makeBy',
  'Effect.orElseSucceed',
  'Effect.suspend',
  'Effect.sync',
  'Iterable.makeBy',
  'Layer.suspend',
  'Layer.sync',
  'Sink.suspend',
  'Sink.sync',
  'Stream.orElseSucceed',
  'Stream.suspend',
  'Stream.sync',
];

/**
 * Whether an arrow function is an argument of a call of one of the `FRESH_VALUE_FUNCTIONS`, as an import of `effect`
 * names it (`Effect.sync`, a bare imported `sync`, a namespace import under another name).
 */
const makesFreshValues = (references: References, arrow: FunctionLike): boolean => {
  const { parent } = arrow;

  return parent.type === 'CallExpression' && isReferenceTo(references, parent.callee, FRESH_VALUE_FUNCTIONS);
};

/**
 * The helper that replaces an arrow function returning an array or
 * object without members, unless a shared one would be mutated.
 */
const helperForEmpty = (makesFresh: boolean, members: readonly unknown[], helper: string): Option.Option<string> => {
  return Option.liftPredicate(helper, () => {
    return Array.isReadonlyArrayEmpty(members) && !makesFresh;
  });
};

/**
 * Whether an expression is the number literal `0`.
 */
const isZero = (expression: ESTree.Expression): expression is LiteralNode => {
  return expression.type === 'Literal' && expression.value === 0;
};

/**
 * Whether a literal's value is a number or a bigint.
 */
const isNumeric = Predicate.or(Predicate.isNumber, Predicate.isBigInt);

/**
 * Whether an expression is a number or bigint literal.
 */
const isNumberLiteral = (expression: ESTree.Expression): expression is LiteralNode => {
  return expression.type === 'Literal' && isNumeric(expression.value);
};

/**
 * The helper that replaces an arrow function returning this unary
 * expression: `void 0`, or a signed number literal such as `-1`.
 */
const helperForUnary = ({ argument, operator }: ESTree.UnaryExpression): Option.Option<string> => {
  return Match.value(operator).pipe(
    Match.when('void', () => {
      return Option.liftPredicate('Function.constUndefined', () => {
        return isZero(argument);
      });
    }),
    Match.whenOr('-', '+', () => {
      return Option.liftPredicate('Function.constant(value)', () => {
        return isNumberLiteral(argument);
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The helper that replaces an arrow function returning this literal:
 * `none` for a regular expression, which keeps its `lastIndex` state.
 */
const helperForLiteral = (literal: LiteralNode): Option.Option<string> => {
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
        return !Predicate.hasProperty(literal, 'regex');
      });
    }),
  );
};

/**
 * The helper that replaces an arrow function returning this identifier:
 * `undefined` of the global scope, or a binding that never changes.
 */
const helperForIdentifier = (references: References, arrow: FunctionLike, identifier: ESTree.IdentifierReference): Option.Option<string> => {
  const isGlobal = !Option.exists(resolveVariable(references.sourceCode, identifier), ({ defs }) => {
    return Array.isReadonlyArrayNonEmpty(defs);
  });

  if (identifier.name === 'undefined' && isGlobal) {
    return Option.some('Function.constUndefined');
  }

  return Option.liftPredicate('Function.constant(value)', () => {
    return isSettledBinding(references, arrow, identifier);
  });
};

/**
 * The helper that replaces an arrow function returning this member: one an `effect` namespace import holds
 * (`Result.failVoid`, `Effect.void`), which never changes; none for a computed member or one of another object.
 */
const helperForMember = (references: References, member: ESTree.MemberExpression): Option.Option<string> => {
  if (member.computed || member.object.type !== 'Identifier') {
    return Option.none();
  }

  return Option.as(referencePath(references, member), 'Function.constant(value)');
};

/**
 * The helper that replaces an arrow function returning this expression, or `none` when the value is none a constant
 * can stand in for: a call, an object or array with content, or a binding that can still change.
 */
const helperFor = (references: References, arrow: FunctionLike, expression: ESTree.Expression): Option.Option<string> => {
  return Match.value(unwrapTypedExpression(expression)).pipe(
    Match.discriminator('type')('Literal', helperForLiteral),
    Match.discriminator('type')('TemplateLiteral', ({ expressions }) => {
      return Option.liftPredicate('Function.constant(value)', () => {
        return Array.isReadonlyArrayEmpty(expressions);
      });
    }),
    Match.discriminator('type')('UnaryExpression', helperForUnary),
    Match.discriminator('type')('ArrayExpression', ({ elements }) => {
      return helperForEmpty(makesFreshValues(references, arrow), elements, 'Function.constant([])');
    }),
    Match.discriminator('type')('ObjectExpression', ({ properties }) => {
      return helperForEmpty(makesFreshValues(references, arrow), properties, 'Function.constant({})');
    }),
    Match.discriminator('type')('Identifier', (identifier) => {
      return helperForIdentifier(references, arrow, identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return helperForMember(references, member);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * What the rule reports about a function: the helper that replaces it and the
 * value it returns; none for a function that does more than return a constant.
 */
const reportedOf = (references: References, node: FunctionLike): Option.Option<Reported> => {
  return Option.flatMap(returnedBy(node), (returned) => {
    const helper = Option.match(returned, {
      onNone: () => {
        return Option.some('Function.constVoid');
      },
      onSome: (expression) => {
        return helperFor(references, node, expression);
      },
    });

    return Option.map(helper, (found) => {
      return {
        helper: found,
        returned,
      };
    });
  });
};

/**
 * Requires `Function.constant` or one of the `Function.const*` helpers for a parameterless arrow
 * function or function expression that only returns a literal, `undefined`, an empty array or object,
 * a binding that does not change, or a member of an `effect` namespace import, except a handler that
 * swallows the failure of a file system call, which `no-swallowed-file-system-error` reports whatever
 * the fix writes. The fix writes the helper and adds `Function` to the module's import of `effect`
 * (or a declaration of its own), except where `functionConstantFix` says why it may not.
 */
export const preferFunctionConstant = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');
    const swallowing = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      'ArrowFunctionExpression, FunctionExpression': (node: FunctionLike) => {
        const reported = reportedOf(references, node);

        if (Option.isNone(reported) || isSwallowingHandler(swallowing, node)) {
          return;
        }

        context.report({
          data: {
            helper: reported.value.helper,
          },
          fix: functionConstantFix(context, node, reported.value),
          messageId: 'useConstant',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Function.constant` or a `Function.const*` helper for a parameterless function that only returns a constant.',
    },
    fixable: 'code',
    messages: {
      useConstant: 'This function only returns a constant. Use `{{helper}}` from `effect`.',
    },
    type: 'suggestion',
  },
});
