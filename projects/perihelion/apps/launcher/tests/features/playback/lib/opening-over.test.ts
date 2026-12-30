import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Option, Ref, SubscriptionRef } from 'effect';
import { TestClock } from 'effect/testing';

import { openingOver } from '#src/features/playback/lib/opening-over.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * What the Stage does for a while, in seconds.
 */
interface Passage {
  readonly run: StageRun;
  readonly seconds: number;
}

/**
 * A Stage whose Opening plays or is paused, with so many seconds left.
 */
const opening = (secondsLeft: number, isPlaying = true): StageRun => {
  return StageRun.cases.Running.make({
    isFlashWarningGiven: true,
    isPlaying,
    openingSecondsLeft: Option.some(secondsLeft),
    seconds: 0,
  });
};

/**
 * A Stage whose Show plays.
 */
const SHOW = StageRun.cases.Running.make({
  isFlashWarningGiven: true,
  isPlaying: true,
  seconds: 1,
});

/**
 * Whether the Opening counts as over once the Stage has done all this, one after the other.
 */
const isOverAfter = Effect.fnUntraced(function* (passages: readonly Passage[]) {
  const isOver = yield* Ref.make(false);
  const stage = yield* SubscriptionRef.make<StageRun>(SHOW);

  const over = openingOver({
    changes: SubscriptionRef.changes(stage),
  });

  yield* Effect.forkChild(Effect.andThen(over, Ref.set(isOver, true)), {
    startImmediately: true,
  });

  yield* Effect.forEach(
    passages,
    ({ run, seconds }) => {
      return Effect.andThen(SubscriptionRef.set(stage, run), TestClock.adjust(Duration.seconds(seconds)));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* Ref.get(isOver);
});

describe('openingOver', () => {
  it.effect.each<{
    readonly isOver: boolean;
    readonly name: string;
    readonly passages: readonly Passage[];
  }>([
    {
      isOver: false,
      name: 'waits while the Opening plays, for longer than any does',
      passages: [
        {
          run: opening(26),
          seconds: 30,
        },
        {
          run: opening(6),
          seconds: 30,
        },
      ],
    },
    {
      isOver: false,
      name: 'waits while the Opening is paused, however long',
      passages: [
        {
          run: opening(26),
          seconds: 6,
        },
        {
          run: opening(20, false),
          seconds: 3600,
        },
      ],
    },
    {
      isOver: false,
      name: 'does not take what the Stage did just before for the end',
      passages: [
        {
          run: SHOW,
          seconds: 1,
        },
        {
          run: opening(26),
          seconds: 60,
        },
      ],
    },
    {
      isOver: false,
      name: 'waits for a Stage that hung as the Opening began, and that tells of it once the last try to connect was answered',
      passages: [
        {
          run: SHOW,
          seconds: 37,
        },
        {
          run: opening(14),
          seconds: 14,
        },
      ],
    },
    {
      isOver: true,
      name: 'ends with the Opening',
      passages: [
        {
          run: opening(26),
          seconds: 26,
        },
        {
          run: SHOW,
          seconds: 39,
        },
      ],
    },
    {
      isOver: true,
      name: 'ends with the Stage',
      passages: [
        {
          run: opening(26),
          seconds: 3,
        },
        {
          run: StageRun.cases.Lost.make({}),
          seconds: 39,
        },
      ],
    },
  ])('$name', ({ isOver, passages }) => {
    return Effect.gen(function* () {
      const isEnded = yield* isOverAfter(passages);

      assert.strictEqual(isEnded, isOver);
    });
  });
});
