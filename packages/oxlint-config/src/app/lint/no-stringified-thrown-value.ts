import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { globalReferences, isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { outermostTypedWrapper } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions whose `catch` option gets what foreign code threw or rejected with.
 */
const CATCHING_CALLS = ['Effect.try', 'Effect.tryPromise', 'Result.try'];

/**
 * The functions whose handler gets a defect.
 */
const DEFECT_HANDLERS = ['Effect.catchDefect', 'Effect.tapDefect', 'Stream.catchDefect', 'Stream.tapDefect'];

/**
 * Whether an options object is an argument of one of the {@link CATCHING_CALLS}.
 */
const isCatchingOptions = (references: References, options: ESTree.Node): boolean => {
  const { parent } = outermostTypedWrapper(options);

  return parent?.type === 'CallExpression' && isReferenceTo(references, parent.callee, CATCHING_CALLS);
};

/**
 * Whether an expression stands where a function that gets a thrown value does: the `catch` of one of the
 * {@link CATCHING_CALLS}, or an argument of one of the {@link DEFECT_HANDLERS}.
 */
const isThrownHandler = (references: References, node: ESTree.Node): boolean => {
  const { parent } = outermostTypedWrapper(node);

  return Option.fromNullishOr(parent).pipe(
    Option.map(
      Match.type<ESTree.Node>().pipe(
        Match.discriminator('type')('Property', (property) => {
          return Option.contains(staticKeyName(property), 'catch') && isCatchingOptions(references, property.parent);
        }),
        Match.discriminator('type')('CallExpression', (call) => {
          return isReferenceTo(references, call.callee, DEFECT_HANDLERS);
        }),
        Match.orElse(Function.constFalse),
      ),
    ),
    Option.getOrElse(Function.constFalse),
  );
};

/**
 * Whether an expression is the thrown value a handler around it gets: the handler's own parameter, not a part taken out
 * of it.
 */
const isThrownValue = (sourceCode: SourceCode, references: References, node: ESTree.Node): boolean => {
  return pipe(
    resolveExpressionBinding(sourceCode, node),
    Option.flatMap((variable) => {
      return Array.head(variable.defs);
    }),
    Option.filter(({ name, node: handler, type }) => {
      return type === 'Parameter' && name.parent === handler;
    }),
    Option.exists(({ node: handler }) => {
      return isThrownHandler(references, handler);
    }),
  );
};

/**
 * Bans the global `String` on what foreign code threw: the parameter of the `catch` of `Effect.try`,
 * `Effect.tryPromise` and `Result.try` and of a handler of defects, and `String` handed on as that handler. A thrown
 * value may be anything: `String` prints `[object Object]` for a plain object, and throws for one without a prototype,
 * inside the very handler that was to give a typed failure. The handler is followed where it is written in place; one
 * declared apart and handed on by its name is not
 * (packages/oxlint-config/docs/accepted-gaps.md#other-accepted-gaps).
 */
export const noStringifiedThrownValue = defineRule({
  create: (context) => {
    const { sourceCode } = context;
    const globals = globalReferences(sourceCode);
    const references = packageAndGlobalReferences(sourceCode, 'effect');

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
