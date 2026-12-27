import { assert, describe, it } from '@effect/vitest';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { isToldAlready } from '#src/features/playback/model/stage-telling.ts';

/**
 * A Show that plays at a moment, its warning answered.
 */
const playingAt = (seconds: number) => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: true,
    seconds,
  });
};

/**
 * A Show held at a moment, its warning answered.
 */
const heldAt = (seconds: number) => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying: false,
    seconds,
  });
};

describe('isToldAlready', () => {
  it('leaves out a Show that plays on by less than a clock shows', () => {
    assert.isTrue(isToldAlready(playingAt(10.1), playingAt(10)));
  });

  it('tells a playing Show every quarter of a second', () => {
    assert.isFalse(isToldAlready(playingAt(10.25), playingAt(10)));
  });

  it('tells a jump back, as where the Score loops', () => {
    assert.isFalse(isToldAlready(playingAt(0.1), playingAt(0.2)));
  });

  it('tells every move of a held Show', () => {
    assert.isFalse(isToldAlready(heldAt(10.1), heldAt(10)));
  });

  it('tells a Show that stops', () => {
    assert.isFalse(isToldAlready(heldAt(10), playingAt(10)));
  });

  it('tells the answer to the warning', () => {
    const unanswered = StageRun.cases.Running.make({
      isFlashWarningGiven: false,
      isPlaying: true,
      seconds: 10,
    });

    assert.isFalse(isToldAlready(playingAt(10), unanswered));
  });
});
