import { Array, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from '../../shared/lib/called-definition.ts';
import { pipeCall, pipedSteps } from '../../shared/lib/effect/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The function that runs an effect again and again, without a pause of its own.
 */
const FOREVER = ['Effect.forever'];

/**
 * The function that runs an effect after a pause.
 */
const DELAY = ['Effect.delay'];

/**
 * Whether a node is a call of one of the given functions.
 */
const isCallOf = (references: References, node: ESTree.Node, functions: readonly string[]): boolean => {
  const call = unwrapSyntax(node);

  return call.type === 'CallExpression' && isReferenceTo(references, call.callee, functions);
};

/**
 * Whether a node is a call of `Effect.delay`: `Effect.delay(effect, duration)`, or the step `Effect.delay(duration)`.
 */
const isDelayCall = (references: References, node: ESTree.Node): boolean => {
  return isCallOf(references, node, DELAY);
};

/**
 * Whether an expression, written out or named in the file, is an effect that a pause comes before:
 * `Effect.delay(effect, duration)`, or a pipe whose last step is `Effect.delay(duration)`.
 */
const isDelayed = (references: References, node: ESTree.Node): boolean => {
  const written = writtenValue(references.sourceCode, node);

  if (written.type !== 'CallExpression') {
    return false;
  }

  return (
    isDelayCall(references, written) ||
    Option.exists(Array.last(pipedSteps(references, written)), (last) => {
      return isDelayCall(references, last);
    })
  );
};

/**
 * Whether a step of a pipe is `Effect.forever`, as the function or called with its options alone.
 */
const isForeverStep = (references: References, step: ESTree.Node): boolean => {
  return isReferenceTo(references, unwrapSyntax(step), FOREVER) || isCallOf(references, step, FOREVER);
};

/**
 * The `Effect.forever` steps of a pipe that repeat a delayed effect: one right after the
 * step `Effect.delay(duration)`, or the first step where the value piped is delayed itself.
 */
const delayedForeverSteps = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  return Array.flatMap(Option.toArray(pipeCall(references, call)), ({ steps, value }) => {
    return Array.filter(steps, (step, index) => {
      if (!isForeverStep(references, step)) {
        return false;
      }

      return Option.match(Array.get(steps, index - 1), {
        onNone: () => {
          return isDelayed(references, value);
        },
        onSome: (before) => {
          return isDelayCall(references, before);
        },
      });
    });
  });
};

/**
 * The call itself where it is `Effect.forever(effect)` over a delayed effect.
 */
const delayedForeverCall = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  if (!isReferenceTo(references, call.callee, FOREVER)) {
    return [];
  }

  const repeatsDelayed = Option.exists(Array.head(call.arguments), (repeated) => {
    return isDelayed(references, repeated);
  });

  if (!repeatsDelayed) {
    return [];
  }

  return [call];
};

/**
 * Bans `Effect.forever` over a delayed effect: `Effect.forever(Effect.delay(effect, duration))`, the same through a
 * pipe (`effect.pipe(Effect.delay(duration), Effect.forever)`), and over a `const` of the file that holds such an
 * effect. It is a schedule written by hand: `Effect.schedule(effect, Schedule.spaced(duration))` waits the duration
 * before each run as the loop does, names the policy, and takes a limit, a jitter or a backoff as one more step.
 *
 * Left alone on purpose: a delay that is not the last step of what repeats, a sleep
 * among the statements of a generator, and a delayed effect another module gives.
 */
export const noForeverOverDelay = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        Array.forEach([...delayedForeverCall(references, node), ...delayedForeverSteps(references, node)], (found) => {
          context.report({
            messageId: 'schedule',
            node: found,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow `Effect.forever` over a delayed effect, which is a schedule written by hand.',
    },
    messages: {
      schedule:
        'This repeats an effect forever with a pause before each run, which is a schedule written by hand. Repeat it on one: `Effect.schedule(effect, Schedule.spaced(duration))` waits the duration before each run, as this does (`Effect.repeat` runs it once at once). Where the loop has to give `never`, as `Effect.forever` does, follow it with `Effect.andThen(Effect.never)`.',
    },
    type: 'suggestion',
  },
});
