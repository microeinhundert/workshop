import { assert, describe, it } from '@effect/vitest';
import { mistypedAt, refusalAt } from '@microeinhundert/test-kit';
import { Effect, Schema, SchemaAST } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';

/**
 * A command with one optional field as the stage reads it, its travel, under the field's name on the wire.
 */
const WireTravel = Schema.Struct({
  travel: deskOptional('Travel', Schema.Finite),
}).pipe(
  Schema.encodeKeys({
    travel: 'Travel',
  }),
);

/**
 * Reads a written travel.
 */
const decodeTravel = Schema.decodeUnknownEffect(WireTravel);

/**
 * Writes a travel as the stage reads it.
 */
const encodeTravel = Schema.encodeEffect(WireTravel);

describe('deskOptional', () => {
  it.effect('reads a value from the object that repeats its name, and an empty object or none as a value left out', () => {
    return Effect.gen(function* () {
      const written = yield* decodeTravel({
        Travel: {
          Travel: 1,
        },
      });

      const echoed = yield* decodeTravel({
        Travel: {},
      });

      const absent = yield* decodeTravel({});

      assert.deepStrictEqual([written, echoed, absent], [{ travel: 1 }, {}, {}]);
    });
  });

  it.effect('writes a value in the object that repeats its name, and a value left out as no field', () => {
    return Effect.gen(function* () {
      const written = yield* encodeTravel({
        travel: 0.5,
      });

      const absent = yield* encodeTravel({});

      assert.deepStrictEqual(
        [written, absent],
        [
          {
            Travel: {
              Travel: 0.5,
            },
          },
          {},
        ],
      );
    });
  });

  it.effect.each([
    {
      input: {
        Travel: {
          travel: 1,
        },
      },
      key: 'travel',
      written: 'a key other than its name',
    },
    {
      input: {
        Travel: {
          Shutter: 1,
          Travel: 1,
        },
      },
      key: 'Shutter',
      written: 'a second key beside its name',
    },
  ])('refuses a field written with $written, which the stage reads as nothing', ({ input, key }) => {
    return Effect.gen(function* () {
      const refusal = yield* Effect.flip(decodeTravel(input));

      assert.strictEqual(refusal.message, refusalAt(['Travel', key], 'the stage reads only Travel here, so it would take the field as left out'));
    });
  });

  it.effect('refuses a bare value, which is not the object an optional field is written in', () => {
    return Effect.gen(function* () {
      const refusal = yield* Effect.flip(
        decodeTravel({
          Travel: 1,
        }),
      );

      assert.strictEqual(refusal.message, mistypedAt(['Travel'], SchemaAST.toEncoded(deskOptional('Travel', Schema.Finite).ast)));
    });
  });
});
