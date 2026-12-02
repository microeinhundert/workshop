import type { NodeServices } from '@effect/platform-node';
import type { GzipCompressor } from '@studio/effect-kit';
import type { Effect } from 'effect';

import { run } from '#src/features/capture/api/specs/node-runtime.ts';

/**
 * What a capture needs of Playwright's `test.step`: runs `body` as a step titled `title` and returns what it returns.
 * A stand-in records the open steps in a unit test, which a real Playwright run does not reach.
 */
export type Step = <Success>(title: string, body: () => Promise<Success>) => Promise<Success>;

/**
 * `stepped` for a `step`: runs an Effect of the capture as a step of the test, so that a failure or the test's timeout
 * is reported with the step it happened in (`failureMessage` of the spec outcome names the innermost one) instead of the
 * test's timeout alone.
 */
export const steppedBy = (step: Step) => {
  return <Success, Failure>(title: string, effect: Effect.Effect<Success, Failure, GzipCompressor | NodeServices.NodeServices>) => {
    return step(title, () => {
      return run(effect);
    });
  };
};
