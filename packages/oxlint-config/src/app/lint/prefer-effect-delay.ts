import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../../shared/lib/called-definition.ts';
import { isEffectFnCall } from '../../shared/lib/effect/effect-fn-body.ts';
import { previousStep } from '../../shared/lib/effect/pipe-calls.ts';
import { isRuntimeFunction } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that runs one effect after another.
 */
const AND_THEN = ['Effect.andThen'];

/**
 * The function that waits for a span of time.
 */
const SLEEP = ['Effect.sleep'];

/**
 * Whether a node is a call of `Effect.sleep(duration)`.
 */
const isSleepCall = (references: References, node: ESTree.Node): boolean => {
  const call = unwrapSyntax(node);

  return call.type === 'CallExpression' && isReferenceTo(references, call.callee, SLEEP);
};

/**
 * Whether a node is the step `Effect.andThen(Effect.sleep(duration))` of a chain.
 */
const isSleepStep = (references: References, node: ESTree.Node): boolean => {
  if (node.type !== 'CallExpression' || !isReferenceTo(references, node.callee, AND_THEN) || !Predicate.isTupleOf(node.arguments, 1)) {
    return false;
  }

  return Option.exists(Array.head(node.arguments), (next) => {
    return isSleepCall(references, next);
  });
};

/**
 * Whether the value or the step of a pipe leaves its chain at the end of a sleep: `Effect.sleep(duration)`, the
 * function `Effect.sleep` a duration is piped into, or `Effect.andThen(Effect.sleep(duration))`.
 */
const endsInSleep = (references: References, node: ESTree.Node): boolean => {
  if (isReferenceTo(references, node, SLEEP)) {
    return true;
  }

  return isSleepCall(references, node) || isSleepStep(references, node);
};

/**
 * Whether the file shows that a node is a function, which `Effect.andThen` calls once the sleep has ended and
 * `Effect.delay` does not take: one it writes, one built by `Effect.fn`, or a `Function.constant`.
 */
const isShownFunction = (references: References, node: ESTree.Node): boolean => {
  const written = writtenValue(references.sourceCode, node);

  if (isRuntimeFunction(written) || isEffectFnCall(references, written)) {
    return true;
  }

  return written.type === 'CallExpression' && isReferenceTo(references, written.callee, ['Function.constant']);
};

/**
 * What an `Effect.andThen` call runs its last argument after: the first argument of `Effect.andThen(first, next)`, or
 * what the pipe that holds `Effect.andThen(next)` runs right before it.
 */
const precedingEffect = (references: References, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  if (Predicate.isTupleOf(call.arguments, 2)) {
    return Array.head(call.arguments);
  }

  return previousStep(references, call);
};

/**
 * Requires `Effect.delay(effect, duration)` to run an effect after a pause, instead of a sleep and the effect after it:
 * `Effect.sleep(duration).pipe(Effect.andThen(effect))`, the same steps through `pipe` or in the middle of a chain, and
 * `Effect.andThen(Effect.sleep(duration), effect)`. A sleep that a step changes first (`TestClock.withLive`), one
 * followed by a function the file shows, which builds its effect once the sleep has ended, and the statements of a
 * generator are left alone.
 */
export const preferEffectDelay = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, AND_THEN)) {
          return;
        }

        const runsEffect = Option.exists(Array.last(node.arguments), (next) => {
          return !isShownFunction(references, next);
        });

        const followsSleep = Option.exists(precedingEffect(references, node), (preceding) => {
          return endsInSleep(references, preceding);
        });

        if (runsEffect && followsSleep) {
          context.report({
            messageId: 'delay',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Effect.delay(effect, duration)` to run an effect after a pause, not `Effect.sleep` and `Effect.andThen`.',
    },
    messages: {
      delay:
        'Run an effect after a pause with `Effect.delay(effect, duration)`, or `effect.pipe(Effect.delay(duration), …)`, not with `Effect.sleep(duration)` and `Effect.andThen(effect)`. In the middle of a chain, `Effect.andThen(Effect.delay(effect, duration))` says both. A function another module gives (`Effect.andThen(load)`) becomes `Effect.delay(Effect.suspend(load), duration)`.',
    },
    type: 'suggestion',
  },
});
