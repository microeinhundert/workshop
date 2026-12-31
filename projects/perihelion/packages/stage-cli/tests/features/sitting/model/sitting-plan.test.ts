import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema, String } from 'effect';

import { plannedPictures, SittingPlan } from '#src/features/sitting/model/sitting-plan.ts';
import type { SittingPicture } from '#src/features/sitting/model/sitting.ts';

/**
 * Reads a plan as its file holds it.
 */
const decodePlan = Schema.decodeUnknownEffect(SittingPlan);

/**
 * A picture that names only what it must.
 */
const FLAMES = {
  name: 'flames',
  seconds: 7.9,
  view: 'floor',
};

describe('Sitting plan', () => {
  it.effect('takes a picture as the View shows it, settled for 60 frames and beside no request, where it names no more', () => {
    return Effect.gen(function* () {
      const plan = yield* decodePlan({
        pictures: [FLAMES],
      });

      const expected: readonly SittingPicture[] = [
        {
          frames: 60,
          name: 'flames',
          requests: [],
          scene: Option.some({
            playedFrom: Option.none(),
            seconds: 7.9,
            view: 'floor',
            zoom: 1,
          }),
          taken: {
            playing: false,
            seconds: 7.9,
            view: 'floor',
            zoom: 1,
          },
        },
      ];

      assert.deepStrictEqual(plannedPictures(plan, Option.none()), expected);
    });
  });

  it.effect('records the second the Show plays into a picture from', () => {
    return Effect.gen(function* () {
      const plan = yield* decodePlan({
        pictures: [
          {
            ...FLAMES,
            playedFrom: 2,
          },
        ],
      });

      assert.deepStrictEqual(
        Array.map(plannedPictures(plan, Option.none()), ({ taken }) => {
          return taken;
        }),
        [
          {
            played_from: 2,
            playing: false,
            seconds: 7.9,
            view: 'floor',
            zoom: 1,
          },
        ],
      );
    });
  });

  it.effect('records the camera placed by hand in place of the View and its zoom, which its pictures do not show', () => {
    return Effect.gen(function* () {
      const plan = yield* decodePlan({
        pictures: [FLAMES],
      });

      const camera = Option.some({
        focalLength: 24,
        position: {
          across: -4,
          toward: 5,
          up: 3.5,
        },
        target: {
          across: 0,
          toward: 5,
          up: 3.5,
        },
      });

      assert.deepStrictEqual(
        Array.map(plannedPictures(plan, camera), ({ taken }) => {
          return taken;
        }),
        [
          {
            camera: '-4,3.5,5',
            focal_length: 24,
            playing: false,
            seconds: 7.9,
            target: '0,3.5,5',
          },
        ],
      );
    });
  });

  it.effect('takes a start a whole 40 seconds before the picture, whatever its decimals', () => {
    return Effect.gen(function* () {
      const { pictures } = yield* decodePlan({
        pictures: [
          {
            ...FLAMES,
            playedFrom: 24.4,
            seconds: 64.4,
          },
        ],
      });

      assert.strictEqual(pictures.length, 1);
    });
  });

  it.effect.each([
    {
      pictures: [],
      what: 'no picture',
    },
    {
      pictures: [FLAMES, FLAMES],
      what: 'two pictures of one name',
    },
    {
      pictures: [
        FLAMES,
        {
          ...FLAMES,
          name: String.toUpperCase(FLAMES.name),
        },
      ],
      what: 'two names that differ in case alone, which are one file on this Mac',
    },
    {
      pictures: [
        {
          ...FLAMES,
          name: 'sitting-start',
        },
      ],
      what: 'the name of the picture a sitting throws away',
    },
    {
      pictures: [
        {
          ...FLAMES,
          playedFrom: 8,
        },
      ],
      what: 'a start after the picture',
    },
    {
      pictures: [
        {
          ...FLAMES,
          playedFrom: 10,
          seconds: 60,
        },
      ],
      what: 'a start too long before the picture',
    },
    {
      pictures: [
        {
          ...FLAMES,
          seconds: 120,
        },
      ],
      what: 'a moment the built-in Score does not reach',
    },
  ])('refuses $what', ({ pictures }) => {
    return Effect.gen(function* () {
      const refused = yield* Effect.flip(
        decodePlan({
          pictures,
        }),
      );

      assert.strictEqual(refused._tag, 'SchemaError');
    });
  });
});
