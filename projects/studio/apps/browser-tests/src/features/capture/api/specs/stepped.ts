import type { Effect } from 'effect';

/**
 * What a capture needs of Playwright's `test.step`: runs `body` as a step titled `title` and returns what it returns.
 * A stand-in records the open steps in a unit test, which a real Playwright run does not reach.
 */
export type Step = <Success>(title: string, body: () => Promise<Success>) => Promise<Success>;

/**
 * What runs an Effect of the capture to a promise: the capture runtime's `run` in Playwright, `Effect.runPromise` in a
 * unit test whose Effects need nothing.
 */
export type Runner<Requirements> = <Success, Failure>(effect: Effect.Effect<Success, Failure, Requirements>) => Promise<Success>;

/**
 * `stepped` for a `step` and a `runner`: runs an Effect of the capture as a step of the test, so that a failure or the
 * test's timeout is reported with the step it happened in (`failureMessage` of the spec outcome names the innermost
 * one) instead of the test's timeout alone.
 */
export const steppedBy = <Requirements>(step: Step, runner: Runner<Requirements>) => {
  return <Success, Failure>(title: string, effect: Effect.Effect<Success, Failure, Requirements>) => {
    return step(title, () => {
      return runner(effect);
    });
  };
};
