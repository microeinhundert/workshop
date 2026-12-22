import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { namedDefinition } from '../../shared/lib/called-definition.ts';
import { bodyIndex } from '../../shared/lib/effect-fn-body.ts';
import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { isNodeOfType, isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';

/**
 * A span name of `Effect.fn`: the literal that spells it and its text.
 */
interface SpanName {
  readonly literal: ESTree.Node;
  readonly text: string;
}

/**
 * The span name of `Effect.fn('Owner.name')(…)`, written as a string or a template literal without expressions, when
 * the expression is such a call.
 */
const spanName = (references: References, value: ESTree.Node | null | undefined): Option.Option<SpanName> => {
  if (value?.type !== 'CallExpression' || value.callee.type !== 'CallExpression' || !isReferenceTo(references, value.callee.callee, ['Effect.fn'])) {
    return Option.none();
  }

  return Option.flatMap(Array.head(value.callee.arguments), (literal) => {
    return Option.map(staticString(literal), (text) => {
      return {
        literal,
        text,
      };
    });
  });
};

/**
 * The last dot-separated segment of a span name: `writeRecord` of `UserStorage.writeRecord`.
 */
const lastSegment = (span: string): string => {
  return pipe(span, String.split('.'), Array.lastNonEmpty);
};

/**
 * A key as a property, a class member or a member access writes it, and whether it is computed.
 */
interface WrittenKey {
  readonly computed: boolean;
  readonly key: ESTree.Node;
}

/**
 * The name a key defines: a plain or string-literal key (`publish`, `'publish'`), or a `#private` field's name without
 * its `#`; none for a computed key that reads a variable.
 */
const keyName = ({ computed, key }: WrittenKey): Option.Option<string> => {
  return Match.value(key).pipe(
    Match.discriminator('type')('PrivateIdentifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.orElse((written) => {
      return staticKeyName({
        computed,
        key: written,
      });
    }),
  );
};

/**
 * The name an assignment target defines: a variable's name, or the member a member target writes (`this.publish`,
 * `bus['publish']`, `this.#publish`).
 */
const targetName = (target: ESTree.Node): Option.Option<string> => {
  return Match.value(target).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return Option.some(name);
    }),
    Match.discriminator('type')('MemberExpression', ({ computed, property }) => {
      return keyName({
        computed,
        key: property,
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Reports a named `Effect.fn` whose span does not end in the name it is bound to.
 */
const checkSpan = (context: Context, references: References) => {
  return (bound: Option.Option<string>, value: ESTree.Node | null | undefined) => {
    const span = spanName(references, value);

    if (Option.isNone(bound) || Option.isNone(span) || lastSegment(span.value.text) === bound.value) {
      return;
    }

    context.report({
      data: {
        name: bound.value,
        span: span.value.text,
      },
      messageId: 'spanName',
      node: span.value.literal,
    });
  };
};

/**
 * Whether a node is a generator function, written in place or declared.
 */
const isGeneratorFunction = (node: ESTree.Node): boolean => {
  if (node.type !== 'FunctionExpression' && node.type !== 'FunctionDeclaration') {
    return false;
  }

  return node.generator;
};

/**
 * Whether a variable is a generator function: a `function*` declaration, or a `const` that holds one.
 */
const isGeneratorVariable = (variable: Variable): boolean => {
  const declared = Array.some(variable.defs, ({ node }) => {
    return isGeneratorFunction(node);
  });

  if (declared) {
    return true;
  }

  return Option.exists(stableConstInitializer(variable), isGeneratorFunction);
};

/**
 * Whether an argument is a generator: written in place, or a name bound to a `function*` declaration or to a `const`
 * holding a generator function.
 */
const isGenerator = (references: References, argument: ESTree.Node): boolean => {
  if (isGeneratorFunction(argument)) {
    return true;
  }

  return pipe(
    Option.liftPredicate(argument, isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.exists(isGeneratorVariable),
  );
};

/**
 * The argument of `Effect.fn` that holds its body.
 */
const bodyArgument = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return Array.get(call.arguments, bodyIndex(call));
};

/**
 * Whether a call is `Effect.fn(function* …)`: `Effect.fn` given its generator without a span name, in place, by name or
 * after its options, which opens no span and still captures a stack frame on every call.
 */
const isAnonymousEffectFn = (references: References, call: ESTree.CallExpression): boolean => {
  return (
    isReferenceTo(references, call.callee, ['Effect.fn']) &&
    Option.exists(bodyArgument(call), (body) => {
      return isGenerator(references, body);
    })
  );
};

/**
 * Whether an argument of `Effect.fn` is a function, written in place or held by a `const` of the file: a body, not a
 * span name.
 */
const isBody = (references: References, argument: ESTree.Node): boolean => {
  return isRuntimeFunction(Option.getOrElse(namedDefinition(references.sourceCode, argument), Function.constant(argument)));
};

/**
 * The span name of a curried `Effect.fn(name)(…)` that is no string literal: a template with an expression, a `+` or a
 * name. An `Effect.fn` that is not called again was given its body, not a span name, and so was one given a function
 * and called at once (`Effect.fn(() => effect)()`).
 */
const assembledSpanName = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  if (call.parent.type !== 'CallExpression' || call.parent.callee !== call || !isReferenceTo(references, call.callee, ['Effect.fn'])) {
    return Option.none();
  }

  return Option.filter(Array.head(call.arguments), (name) => {
    return Option.isNone(staticString(name)) && !isBody(references, name);
  });
};

/**
 * Reports an `Effect.fn` without a span name, or else one whose span name is no string literal.
 */
const checkConstructor = (context: Context, references: References, call: ESTree.CallExpression) => {
  if (isAnonymousEffectFn(references, call)) {
    context.report({
      messageId: 'anonymous',
      node: call,
    });

    return;
  }

  const assembled = assembledSpanName(references, call);

  if (Option.isSome(assembled)) {
    context.report({
      messageId: 'assembled',
      node: assembled.value,
    });
  }
};

/**
 * Requires the span name of `Effect.fn('Owner.name')` to end in the name of the constant, property, class member
 * (`#private` fields included) or assignment target it defines, as Effect's guide asks, so that a trace and a stack
 * frame name the same function, and to be written out as a string literal, since a name put together at run time cannot
 * be checked against the function. An `Effect.fn` given its generator directly, without a span name, is reported too:
 * it pays for a stack frame and opens no span, so it is either `Effect.fnUntraced` or a named
 * `Effect.fn('Owner.name')`.
 */
export const effectFnSpanName = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');
    const check = checkSpan(context, references);

    return {
      AssignmentExpression: (node) => {
        check(targetName(node.left), node.right);
      },
      CallExpression: (node) => {
        checkConstructor(context, references, node);
      },
      Property: (node) => {
        check(keyName(node), node.value);
      },
      PropertyDefinition: (node) => {
        check(keyName(node), node.value);
      },
      VariableDeclarator: (node) => {
        check(targetName(node.id), node.init);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the span name of Effect.fn to end in the name of the function it defines, and Effect.fn to have one.',
    },
    messages: {
      anonymous: "`Effect.fn(function* …)` without a span name opens no span but still captures a stack frame on every call. Write `Effect.fnUntraced(function* …)`, or name the span: `Effect.fn('Owner.name')(function* …)`.",
      assembled:
        "This span name is put together at run time, so nothing checks it against the function it names, and it drifts from it. Write it out as a string literal that ends in the function's name, `Effect.fn('Owner.name')`; what varies between calls is an attribute of the span (`Effect.annotateCurrentSpan`).",
      spanName: 'The span `{{span}}` does not name `{{name}}`. End the span name in the function name, as in `Owner.{{name}}`.',
    },
    type: 'suggestion',
  },
});
