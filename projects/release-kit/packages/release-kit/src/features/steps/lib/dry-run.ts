import { Effect } from 'effect';

import { Runner } from '#src/shared/api/runner.ts';

/**
 * Writes that a job of a dry run did nothing.
 */
export const dryRunNotice = Effect.fn('dryRunNotice')(function* (job: string) {
  const runner = yield* Runner;

  yield* runner.notice(`A dry run writes nothing: the ${job} job did nothing.`);
});
