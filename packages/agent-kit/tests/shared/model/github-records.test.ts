import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { CheckRunSchema } from '#src/shared/model/github-records.ts';

/**
 * Decodes a check run as GitHub answers it.
 */
const decodeCheckRun = Schema.decodeUnknownEffect(CheckRunSchema);

describe('GitHub records', () => {
  it.effect('fail on a malformed timestamp, which would otherwise be mis-ordered, instead of reading it as text', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        decodeCheckRun({
          conclusion: null,
          name: 'Tasks',
          started_at: 'yesterday-ish',
          status: 'queued',
        }),
      );

      assert.include(failure.message, 'started_at');
    });
  });

  it.effect('read the start of a run that has not started as null', () => {
    return Effect.gen(function* () {
      const run = yield* decodeCheckRun({
        conclusion: null,
        name: 'Tasks',
        started_at: null,
        status: 'queued',
      });

      assert.isNull(run.started_at);
    });
  });
});
