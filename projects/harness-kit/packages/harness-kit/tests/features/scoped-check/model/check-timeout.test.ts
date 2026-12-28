import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { commandsTime, unfinishedText } from '#src/features/scoped-check/model/check-timeout.ts';

describe('the time of a stop check', () => {
  it('leaves the check 5 seconds to answer, or half of a time too short for that', () => {
    assert.strictEqual(Duration.toMillis(commandsTime(Duration.minutes(5))), 295_000);
    assert.strictEqual(Duration.toMillis(commandsTime(Duration.seconds(4))), 2000);
  });

  it('is told of an unfinished command in whole seconds, or that the command never started', () => {
    assert.strictEqual(unfinishedText(Duration.millis(191_800)), 'did not finish in the 3m 12s it had');
    assert.strictEqual(unfinishedText(Duration.zero), 'was not started before the time was up');
  });
});
