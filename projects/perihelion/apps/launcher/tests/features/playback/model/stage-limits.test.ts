import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { StageLimits } from '#src/features/playback/model/stage-limits.ts';

describe('StageLimits', () => {
  it.effect('gives the first start on a machine minutes, and a Stage that falls silent seconds', () => {
    return Effect.gen(function* () {
      const { answer, check, reconnect, start } = yield* StageLimits;
      const silence = Duration.sum(check, Duration.sum(answer, reconnect));

      assert.isAtLeast(Duration.toMinutes(start), 2);
      assert.isAtMost(Duration.toSeconds(silence), 30);
    });
  });
});
