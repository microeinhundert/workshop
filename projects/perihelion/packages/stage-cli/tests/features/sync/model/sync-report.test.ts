import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, Option } from 'effect';

import { BEAT_RATE } from '#src/features/sync/model/click-track.ts';
import { requireSyncReport } from '#src/features/sync/model/sync-report.ts';
import { FILM, HeardRecordings, SCREEN } from '#tests/helpers/heard-recordings.ts';
import { LEAD, madeFrames } from '#tests/helpers/made-recordings.ts';

/**
 * How long the search for the clicks may take: about 6 seconds alone.
 */
const SEARCH_TIMEOUT = Duration.seconds(60);

layer(HeardRecordings.layer, {
  timeout: SEARCH_TIMEOUT,
})('Sync of light and sound', (it) => {
  it.effect('is measured in every round of a recording of the screen to a few milliseconds', () => {
    return Effect.gen(function* () {
      const { screen } = yield* HeardRecordings;
      const { clicks, frame, isWithinBar, rounds } = yield* Effect.fromResult(requireSyncReport(screen, madeFrames(SCREEN)));

      assert.deepStrictEqual(
        Array.map(rounds, ({ atSeconds, hits, mean }) => {
          return [atSeconds, hits, Math.abs(mean - 25) < 3];
        }),
        [
          [45, 6, true],
          [135, 6, true],
          [225, 6, true],
          [315, 6, true],
        ],
      );
      assert.strictEqual(clicks, 768);
      assert.strictEqual(frame, 16.7);
      assert.isTrue(isWithinBar);
    });
  });

  it.effect('is measured in a film of uneven frames with noise, echoes and struck keys, before the sound as a negative number', () => {
    return Effect.gen(function* () {
      const { film } = yield* HeardRecordings;
      const { isWithinBar, rounds } = yield* Effect.fromResult(requireSyncReport(film, madeFrames(FILM)));

      // A frame is named by the moment its exposure begins, so the light is read early by up to the 4 ms of that.
      assert.deepStrictEqual(
        Array.map(rounds, ({ hits, mean }) => {
          return [hits, Math.abs(mean + 34) < 6];
        }),
        Array.replicate([6, true], 4),
      );
      assert.isTrue(isWithinBar);
    });
  });

  it.effect.each([
    {
      change: 0,
      offset: 0.05,
      offsetGain: 0,
      title: 'lie more than 40 ms apart all along',
    },
    {
      change: 37.5,
      offset: -0.02,
      offsetGain: 0.05,
      title: 'part by more than 10 ms from the first round to the last',
    },
  ])('is over the bar where the two $title', ({ change, offset, offsetGain }) => {
    return Effect.gen(function* () {
      const { screen } = yield* HeardRecordings;

      const report = yield* Effect.fromResult(
        requireSyncReport(
          screen,
          madeFrames({
            ...SCREEN,
            offset,
            offsetGain,
          }),
        ),
      );

      assert.isFalse(report.isWithinBar);
      assert.isBelow(Math.abs(report.change - change), 2 * report.changeUncertainty);
    });
  });

  it.effect('is measured by the frame of the recorder where it left the ones before a hit out, since nothing had changed', () => {
    return Effect.gen(function* () {
      const { screen } = yield* HeardRecordings;

      const sparse = Array.filter(madeFrames(SCREEN), ({ seconds }) => {
        const beats = (seconds - LEAD - SCREEN.offset) * BEAT_RATE;

        return beats % 1 < 0.75;
      });

      const { frame, rounds } = yield* Effect.fromResult(requireSyncReport(screen, sparse));

      assert.strictEqual(frame, 16.7);
      assert.deepStrictEqual(
        Array.map(rounds, ({ hits, mean }) => {
          return [hits, Math.abs(mean - 25) < 9];
        }),
        Array.replicate([6, true], 4),
      );
    });
  });

  it.effect('is not measured where a frame was written only for each new picture of a stage that draws 20 a second', () => {
    return Effect.gen(function* () {
      const { screen } = yield* HeardRecordings;

      const paced = Array.filter(madeFrames(SCREEN), (_, frame) => {
        return frame % 3 === 0;
      });

      const failure = yield* Effect.flip(Effect.fromResult(requireSyncReport(screen, paced)));

      assert.strictEqual(failure._tag, 'FramesTooFew');
      assert.include(failure.message, 'a frame only every 50 ms');
    });
  });

  it.effect.each([
    {
      heard: (clicks: readonly Option.Option<number>[]) => {
        return Array.append(Array.drop(clicks, 1), Option.none());
      },
      problem: 'the first click is probably missing',
      title: 'the first click is missing, so that each is taken for the one before it',
    },
    {
      heard: (clicks: readonly Option.Option<number>[]) => {
        return Array.map(clicks, (click, beat) => {
          return Option.filter(click, Function.constant(beat < 200));
        });
      },
      problem: 'Only 0 of the 6 clicks that the hits from second 135 of the Track on',
      title: 'the sound was cut, so that the clicks after it are not where they should be',
    },
  ])('fails as ClicksUnheard, rather than blame the light, where $title', ({ heard, problem }) => {
    return Effect.gen(function* () {
      const { screen } = yield* HeardRecordings;
      const failure = yield* Effect.flip(Effect.fromResult(requireSyncReport(heard(screen), madeFrames(SCREEN))));

      assert.strictEqual(failure._tag, 'ClicksUnheard');
      assert.include(failure.message, problem);
    });
  });

  it.effect.each([
    {
      offset: 0.15,
    },
    {
      offset: -0.25,
    },
  ])('is told from the next beat at $offset s, with a stage that draws ten pictures a second', ({ offset }) => {
    return Effect.gen(function* () {
      const { film } = yield* HeardRecordings;

      const { isWithinBar, rounds } = yield* Effect.fromResult(
        requireSyncReport(
          film,
          madeFrames({
            ...FILM,
            offset,
            stageRate: Option.some(10.3),
          }),
        ),
      );

      // The next picture shows a hit half a picture late on the mean.
      assert.deepStrictEqual(
        Array.map(rounds, ({ hits, mean, uncertainty }) => {
          return [hits, Math.abs(mean - 1000 * (offset + 0.5 / 10.3)) < 3 * uncertainty];
        }),
        Array.replicate([6, true], 4),
      );
      assert.isFalse(isWithinBar);
    });
  });

  it.effect('is not measured where the light only swells, as softened flashes do', () => {
    return Effect.gen(function* () {
      const { film } = yield* HeardRecordings;

      const swelling = Array.map(madeFrames(FILM), ({ seconds }) => {
        return {
          level: 60 + 20 * Math.sin(seconds * 3),
          seconds,
        };
      });

      const failure = yield* Effect.flip(Effect.fromResult(requireSyncReport(film, swelling)));

      assert.strictEqual(failure._tag, 'HitsUnseen');
      assert.include(failure.message, 'Only 0 of the 6 hits from second 45 of the Track on');
    });
  });
});
