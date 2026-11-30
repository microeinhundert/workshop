import { Array, Option, pipe, Predicate, Result } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';

/**
 * The recovery combinators whose only argument besides the effect is the handler: data-last with one argument,
 * data-first with the effect before it.
 */
const ONE_HANDLER = ['Effect.catch', 'Effect.catchCause', 'Effect.catchDefect', 'Effect.catchEager'];

/**
 * The recovery combinators whose first argument is a tag, a predicate, a filter or, data-first, the effect, and whose
 * later arguments (or the members of a handler map) are handlers.
 */
const LATER_HANDLERS = ['Effect.catchCauseFilter', 'Effect.catchCauseIf', 'Effect.catchFilter', 'Effect.catchIf', 'Effect.catchReason', 'Effect.catchReasons', 'Effect.catchTag', 'Effect.catchTags'];

/**
 * The `Effect` constants that are effects, not functions.
 */
const EFFECT_VALUES = ['Effect.interrupt', 'Effect.never', 'Effect.succeedNone', 'Effect.undefined', 'Effect.void', 'Effect.yieldNow'];

/**
 * The `Effect` constructors whose call is an effect, not a function.
 */
const EFFECT_CONSTRUCTORS = [
  'Effect.die',
  'Effect.dieMessage',
  'Effect.fail',
  'Effect.failCause',
  'Effect.failSync',
  'Effect.gen',
  'Effect.log',
  'Effect.logDebug',
  'Effect.logError',
  'Effect.logFatal',
  'Effect.logInfo',
  'Effect.logTrace',
  'Effect.logWarning',
  'Effect.succeed',
  'Effect.succeedSome',
  'Effect.suspend',
  'Effect.sync',
];

/**
 * Whether the first argument of a recovery call is a handler: the only argument of a one-handler combinator, or the
 * handler map of `catchTags`, which comes first data-last. Otherwise it is the effect, a tag, a predicate or a filter.
 */
const isFirstHandler = (references: References, node: ESTree.CallExpression) => {
  if (Predicate.isTupleOf(node.arguments, 1) && isReferenceTo(references, node.callee, ONE_HANDLER)) {
    return true;
  }

  return Option.exists(Array.head(node.arguments), (argument) => {
    return argument.type === 'ObjectExpression';
  });
};

/**
 * The handler arguments of a recovery call: the arguments after the effect or the tag, and the values of a handler map
 * among them.
 */
const handlerArguments = (references: References, node: ESTree.CallExpression) => {
  const skipped = isFirstHandler(references, node) ? 0 : 1;

  return Array.flatMap(Array.drop(node.arguments, skipped), (argument): readonly ESTree.Node[] => {
    if (argument.type !== 'ObjectExpression') {
      return [argument];
    }

    return Array.filterMap(argument.properties, (property) => {
      if (property.type !== 'Property') {
        return Result.failVoid;
      }

      return Result.succeed(property.value);
    });
  });
};

/**
 * Whether a node is a call.
 */
const isCall = isNodeOfType('CallExpression');

/**
 * Whether a node is an effect written in place of a handler: an `Effect` constant such as `Effect.succeedNone`, or a
 * call of an `Effect` constructor such as `Effect.succeed(value)`.
 */
const isEffectValue = (references: References, node: ESTree.Node) => {
  if (isCall(node)) {
    return isReferenceTo(references, node.callee, EFFECT_CONSTRUCTORS);
  }

  return isReferenceTo(references, node, EFFECT_VALUES);
};

/**
 * Requires the handler of an `Effect.catch*` combinator to be a function. A handler that is an effect
 * (`Effect.catchReason('PlatformError', 'NotFound', Effect.succeedNone)`) is a TS2345 error, and the program dies with
 * "f is not a function" when the combinator runs. A function, a reference to one (`Effect.fail`, `Effect.die`) or a
 * name the rule cannot see into passes; `Function.constant(effect)` is the handler that answers with an effect.
 */
export const requireCatchHandlerFunction = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, [...ONE_HANDLER, ...LATER_HANDLERS])) {
          return;
        }

        pipe(
          handlerArguments(references, node),
          Array.filter((handler) => {
            return isEffectValue(references, handler);
          }),
          Array.forEach((handler) => {
            context.report({
              messageId: 'effectHandler',
              node: handler,
            });
          }),
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the handler of an Effect.catch* combinator to be a function, not an effect.',
    },
    messages: {
      effectHandler: 'A recovery handler is a function of the failure, not an effect: this one fails the type check (TS2345) and dies with "f is not a function" when it runs. Wrap it: `Function.constant(effect)`.',
    },
    type: 'problem',
  },
});
