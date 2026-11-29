import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isCommand, type MakeScope } from './child-process-options.ts';
import { isCall, pipeline } from './pipelines.ts';
import { isReferenceTo } from './references.ts';

/**
 * The `Effect` functions that run an effect they are given: a command is an effect whose evaluation spawns it, so
 * giving one to these hands its raw handle on.
 */
const EFFECT_RUNNERS = ['Effect.andThen', 'Effect.flatMap', 'Effect.scoped', 'Effect.tap'];

/**
 * Whether a node is `yield*` of a command, which spawns it and yields its handle.
 */
const isYieldedCommand = (scope: MakeScope, node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('YieldExpression', ({ argument }) => {
      return Option.exists(Option.fromNullishOr(argument), (yielded) => {
        return isCommand(scope, yielded);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a pipeline step is one of the `Effect` functions that run an effect: `Effect.flatMap(…)`, or `Effect.scoped`.
 */
const isRunnerStep = (scope: MakeScope, step: ESTree.Node): boolean => {
  if (isReferenceTo(scope.references, step, EFFECT_RUNNERS)) {
    return true;
  }

  return isCall(step) && isReferenceTo(scope.references, step.callee, EFFECT_RUNNERS);
};

/**
 * Whether a call is a pipeline that starts from a command and has a step that runs an effect.
 */
const isPipedIntoRunner = (scope: MakeScope, call: ESTree.CallExpression): boolean => {
  return Option.exists(pipeline(scope.references, call), ({ source, steps }) => {
    if (!isCommand(scope, source)) {
      return false;
    }

    return Array.some(steps, (step) => {
      return isRunnerStep(scope, step);
    });
  });
};

/**
 * Whether a call gives a command to an `Effect` function that runs it, as `Effect.flatMap(command, …)`, or pipes it into one,
 * as `command.pipe(Effect.flatMap(…))` and `pipe(command, Effect.scoped)`.
 */
const isCommandRunByEffect = (scope: MakeScope, call: ESTree.CallExpression): boolean => {
  const given = pipe(
    Array.head(call.arguments),
    Option.filter(() => {
      return isReferenceTo(scope.references, call.callee, EFFECT_RUNNERS);
    }),
    Option.exists((first) => {
      return isCommand(scope, first);
    }),
  );

  return given || isPipedIntoRunner(scope, call);
};

/**
 * Whether a node runs a command as an effect, which spawns it and leaves its handle undrained: `yield*` of a command, or a
 * command given to or piped into `Effect.flatMap`, `andThen`, `tap` or `scoped`.
 */
export const isCommandRunAsEffect = (scope: MakeScope, node: ESTree.Node): boolean => {
  if (isYieldedCommand(scope, node)) {
    return true;
  }

  return isCall(node) && isCommandRunByEffect(scope, node);
};
