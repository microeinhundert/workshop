import { Array, Clock, Duration, Effect, Option, Result } from 'effect';

import type { CaseAuthor } from '#src/authoring/case-author.ts';
import type { PlannedCase } from '#src/plan/plan.ts';
import type { CaseResult, NotTested } from '#src/results/manifest.ts';
import { runCase, type RunOptions } from '#src/run/case-run.ts';
import type { ToolFailed } from '#src/tools/tool-failed.ts';

/**
 * Why a planned case did not run when the run's time was up.
 */
const OUT_OF_TIME = "The run's time limit was reached before this case finished.";

/**
 * What running the cases of a plan needs besides where they run: who authors the spec of a case, and how long the
 * whole run may take.
 */
export interface PlanRunOptions<Requirements> extends RunOptions {
  readonly authorFor: (planned: PlannedCase) => Effect.Effect<CaseAuthor, ToolFailed, Requirements>;
  readonly timeLimit: Duration.Duration;
}

/**
 * A planned case the time limit left out.
 */
const outOfTime = (planned: PlannedCase): NotTested => {
  return { reason: OUT_OF_TIME, userStory: planned.userStory };
};

/**
 * Runs one case within the time the run has left at the given deadline. A case that would start after the deadline
 * does not start; a case the deadline interrupts stops with its Site. Both are reported as not tested.
 */
const runUntil = <Requirements>(deadlineMillis: number, options: PlanRunOptions<Requirements>) => {
  return Effect.fnUntraced(function* (planned: PlannedCase) {
    const now = yield* Clock.currentTimeMillis;

    if (now >= deadlineMillis) {
      return Result.fail(outOfTime(planned));
    }

    const author = yield* options.authorFor(planned);
    const finished = yield* Effect.timeoutOption(runCase(planned, author, options), Duration.millis(deadlineMillis - now));

    return Option.match(finished, {
      onNone: () => {
        return Result.fail(outOfTime(planned));
      },
      onSome: (result: CaseResult) => {
        return Result.succeed(result);
      },
    });
  });
};

/**
 * Runs the cases of a plan one after another, each to its verdict, until they are done or the run's time limit is
 * reached, and returns the results with the cases the time limit left out.
 */
export const runCases = Effect.fn('runCases')(function* <Requirements>(cases: readonly PlannedCase[], options: PlanRunOptions<Requirements>) {
  const started = yield* Clock.currentTimeMillis;
  const outcomes = yield* Effect.forEach(cases, runUntil(started + Duration.toMillis(options.timeLimit), options), { concurrency: 1 });

  return { cases: Array.getSuccesses(outcomes), notTested: Array.getFailures(outcomes) };
});
