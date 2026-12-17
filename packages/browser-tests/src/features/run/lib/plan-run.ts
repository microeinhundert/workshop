import { Array, DateTime, Duration, Effect, Function, Option, Result } from 'effect';

import type { CaseAuthor } from '#src/features/authoring/model/case-author.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';
import type { CaseResult, NotTested } from '#src/features/results/model/manifest.ts';
import { runCase, type RunOptions } from '#src/features/run/lib/case-run.ts';
import type { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Why a planned case did not run when the run's time was up.
 */
const OUT_OF_TIME = "The run's time limit was reached before this case finished.";

/**
 * What running the cases of a plan needs besides where they run: who authors the spec of a case, and when the whole
 * run must end.
 */
interface PlanRunOptions<Requirements> extends RunOptions {
  readonly authorFor: (planned: PlannedCase) => Effect.Effect<CaseAuthor, ToolFailed, Requirements>;
  readonly deadline: DateTime.Utc;
}

/**
 * A planned case the time limit left out.
 */
const outOfTime = (planned: PlannedCase): NotTested => {
  return {
    reason: OUT_OF_TIME,
    userStory: planned.userStory,
  };
};

/**
 * The time left until a deadline; zero or less once it has passed.
 */
export const timeLeft = (deadline: DateTime.Utc) => {
  return Effect.map(DateTime.now, (now) => {
    return DateTime.distance(now, deadline);
  });
};

/**
 * Runs one case within the time the run has left before its deadline. A case that would start after the deadline
 * does not start; a case the deadline interrupts stops with its Playwright run. Both are reported as not tested.
 */
const runUntil = <Requirements>(options: PlanRunOptions<Requirements>) => {
  return Effect.fnUntraced(function* (planned: PlannedCase) {
    const left = yield* timeLeft(options.deadline);

    if (!Duration.isPositive(left)) {
      return Result.fail(outOfTime(planned));
    }

    const author = yield* options.authorFor(planned);
    const finished = yield* Effect.timeoutOption(runCase(planned, author, options), left);

    return Option.match(finished, {
      onNone: Function.constant(Result.fail(outOfTime(planned))),
      onSome: (result: CaseResult) => {
        return Result.succeed(result);
      },
    });
  });
};

/**
 * Runs the cases of a plan one after another, each to its verdict, until they are done or the run's deadline is
 * reached, and returns the results with the cases the deadline left out.
 */
export const runCases = Effect.fn('runCases')(function* <Requirements>(cases: readonly PlannedCase[], options: PlanRunOptions<Requirements>) {
  const outcomes = yield* Effect.forEach(cases, runUntil(options), {
    concurrency: 1,
  });

  return {
    cases: Array.getSuccesses(outcomes),
    notTested: Array.getFailures(outcomes),
  };
});
