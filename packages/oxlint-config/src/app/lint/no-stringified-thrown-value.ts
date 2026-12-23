import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { containsNode, parentOfType, type PropertyNode } from '../../shared/lib/node-types.ts';
import { globalReferences, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

/**
 * The packages whose functions hand on what foreign code threw.
 */
const PACKAGES = ['effect', 'effect/cli', 'effect/reactivity', '@effect/platform-node'];

/**
 * The options that hold a function of what foreign code threw or rejected with, each with the functions that read it.
 */
const THROWN_OPTIONS: readonly {
  readonly callees: readonly string[];
  readonly name: string;
}[] = [
  {
    callees: ['Effect.try', 'Effect.tryPromise', 'Result.try'],
    name: 'catch',
  },
  {
    callees: [
      'Channel.fromReadableStream',
      'Channel.fromTransformStream',
      'Channel.fromWritableStream',
      'NodeSink.fromWritable',
      'NodeSink.fromWritableChannel',
      'NodeSink.pullIntoWritable',
      'NodeStream.fromDuplex',
      'NodeStream.fromReadable',
      'NodeStream.fromReadableChannel',
      'NodeStream.pipeThroughDuplex',
      'NodeStream.toArrayBuffer',
      'NodeStream.toString',
      'NodeStream.toUint8Array',
      'Sink.fromWritableStream',
      'Stream.fromReadableStream',
    ],
    name: 'onError',
  },
  {
    callees: ['AsyncResult.matchWithError', 'AsyncResult.matchWithWaiting'],
    name: 'onDefect',
  },
];

/**
 * The functions an argument of which is a function of a defect, or of what foreign code threw, each with where it
 * stands among the arguments: the last one, or a place of its own where a shorter call ends in another handler
 * (`Effect.effectify(fn, onError)`, whose `onError` gets a typed error).
 */
const THROWN_ARGUMENTS: readonly {
  readonly callees: readonly string[];
  readonly handler: (passed: readonly ESTree.Argument[]) => Option.Option<ESTree.Argument>;
}[] = [
  {
    callees: [
      'Argument.mapTryCatch',
      'Channel.catchDefect',
      'Channel.fromAsyncIterable',
      'Channel.fromAsyncIterableArray',
      'Effect.catchDefect',
      'Effect.tapDefect',
      'Effect.trackDefects',
      'Flag.mapTryCatch',
      'Param.mapTryCatch',
      'Stream.catchDefect',
      'Stream.fromAsyncIterable',
      'Stream.tapDefect',
    ],
    handler: Array.last,
  },
  {
    callees: ['Effect.effectify'],
    handler: Array.get(2),
  },
];

/**
 * Whether a property is one of the {@link THROWN_OPTIONS} in an options object of a call that reads it.
 */
const isThrownOption = (references: References, property: PropertyNode): boolean => {
  return Option.exists(parentOfType(outermostTypedWrapper(property.parent), 'CallExpression'), ({ callee }) => {
    return Array.some(THROWN_OPTIONS, ({ callees, name }) => {
      return Option.contains(staticKeyName(property), name) && isReferenceTo(references, callee, callees);
    });
  });
};

/**
 * Whether an argument of a call is one of the {@link THROWN_ARGUMENTS}.
 */
const isThrownArgument = (references: References, call: ESTree.CallExpression, argument: ESTree.Node): boolean => {
  return Array.some(THROWN_ARGUMENTS, ({ callees, handler }) => {
    return isReferenceTo(references, call.callee, callees) && containsNode(handler(call.arguments), argument);
  });
};

/**
 * Whether an expression stands where a function of a thrown value does: one of the {@link THROWN_OPTIONS} or of the
 * {@link THROWN_ARGUMENTS}.
 */
const isThrownHandler = (references: References, node: ESTree.Node): boolean => {
  const handler = outermostTypedWrapper(node);

  return Option.fromNullishOr(handler.parent).pipe(
    Option.map(
      Match.type<ESTree.Node>().pipe(
        Match.discriminator('type')('Property', (property) => {
          return isThrownOption(references, property);
        }),
        Match.discriminator('type')('CallExpression', (call) => {
          return isThrownArgument(references, call, handler);
        }),
        Match.orElse(Function.constFalse),
      ),
    ),
    Option.getOrElse(Function.constFalse),
  );
};

/**
 * Whether an expression is the thrown value a handler around it gets: the handler's first parameter, not a part taken
 * out of it, and none of the typed values some handlers get beside it.
 */
const isThrownValue = (sourceCode: SourceCode, references: References, node: ESTree.Node): boolean => {
  return pipe(
    resolveExpressionBinding(sourceCode, node),
    Option.flatMap((variable) => {
      return Array.head(variable.defs);
    }),
    Option.filter(({ name, node: handler }) => {
      return isFunctionLike(handler) && containsNode(Array.head(handler.params), name);
    }),
    Option.exists(({ node: handler }) => {
      return isThrownHandler(references, handler);
    }),
  );
};

/**
 * Bans the global `String` on what foreign code threw: the parameter of the `catch` of `Effect.try`,
 * `Effect.tryPromise` and `Result.try`, of a handler of defects and of the `onError` of a stream, a channel, a sink or
 * a parsed parameter, and `String` handed on as that handler. A thrown value may be anything: `String` prints
 * `[object Object]` for a plain object, and throws for one without a prototype, inside the very handler that was to
 * give a typed failure. The handler is followed where it is written in place; one declared apart and handed on by its
 * name is not (packages/oxlint-config/docs/accepted-gaps.md#other-accepted-gaps).
 */
export const noStringifiedThrownValue = defineRule({
  create: (context) => {
    const { sourceCode } = context;
    const globals = globalReferences(sourceCode);
    const references = packageAndGlobalReferences(sourceCode, ...PACKAGES);

    /**
     * Reports the constructor on its own where the function that gets the thrown value stands.
     */
    const reportHandler = (node: ESTree.Node) => {
      if (isReferenceTo(globals, node, ['String']) && isThrownHandler(references, node)) {
        context.report({
          messageId: 'stringifiedThrownValue',
          node,
        });
      }
    };

    return {
      CallExpression: (node) => {
        Array.forEach(node.arguments, reportHandler);

        const isStringified = Option.exists(Array.head(node.arguments), (argument) => {
          return isReferenceTo(globals, node.callee, ['String']) && isThrownValue(sourceCode, references, argument);
        });

        if (isStringified) {
          context.report({
            messageId: 'stringifiedThrownValue',
            node,
          });
        }
      },
      Property: ({ value }) => {
        reportHandler(value);
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow turning a thrown value into text with the global `String`.',
    },
    messages: {
      stringifiedThrownValue:
        '`String` prints `[object Object]` for a thrown object and throws for one without a prototype, which turns the failure this handler makes into a defect. Write `thrownText(cause)` of `@microeinhundert/effect-kit`, which gives an error its name and message, leaves a text as it is and formats any other value, or `Formatter.format(cause)` of `effect` where the module cannot import it.',
    },
    type: 'problem',
  },
});
