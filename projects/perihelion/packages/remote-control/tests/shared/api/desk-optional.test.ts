import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema, SchemaAST } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { mistypedAt, refusalAt } from '#tests/helpers/schema-issues.ts';

/**
 * A command with one optional field as the stage reads it, its dimmer, under the field's name on the wire.
 */
const WireDimmer = Schema.Struct({
  dimmer: deskOptional('Dimmer', Schema.Finite),
}).pipe(
  Schema.encodeKeys({
    dimmer: 'Dimmer',
  }),
);

/**
 * Reads a written dimmer.
 */
const decodeDimmer = Schema.decodeUnknownEffect(WireDimmer);

/**
 * Writes a dimmer as the stage reads it.
 */
const encodeDimmer = Schema.encodeEffect(WireDimmer);

describe('deskOptional', () => {
  it.effect('reads a value from the object that repeats its name, and an empty object or none as a value left out', () => {
    return Effect.gen(function* () {
      const written = yield* decodeDimmer({
        Dimmer: {
          Dimmer: 1,
        },
      });

      const echoed = yield* decodeDimmer({
        Dimmer: {},
      });

      const absent = yield* decodeDimmer({});

      assert.deepStrictEqual([written, echoed, absent], [{ dimmer: 1 }, {}, {}]);
    });
  });

  it.effect('writes a value in the object that repeats its name, and a value left out as no field', () => {
    return Effect.gen(function* () {
      const written = yield* encodeDimmer({
        dimmer: 0.5,
      });

      const absent = yield* encodeDimmer({});

      assert.deepStrictEqual(
        [written, absent],
        [
          {
            Dimmer: {
              Dimmer: 0.5,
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
        Dimmer: {
          dimmer: 1,
        },
      },
      key: 'dimmer',
      written: 'a key other than its name',
    },
    {
      input: {
        Dimmer: {
          Dimmer: 1,
          Shutter: 1,
        },
      },
      key: 'Shutter',
      written: 'a second key beside its name',
    },
  ])('refuses a field written with $written, which the stage reads as nothing', ({ input, key }) => {
    return Effect.gen(function* () {
      const refusal = yield* Effect.flip(decodeDimmer(input));

      assert.strictEqual(refusal.message, refusalAt(['Dimmer', key], 'the stage reads only Dimmer here, so it would take the field as left out'));
    });
  });

  it.effect('refuses a bare value, which is not the object an optional field is written in', () => {
    return Effect.gen(function* () {
      const refusal = yield* Effect.flip(
        decodeDimmer({
          Dimmer: 1,
        }),
      );

      assert.strictEqual(refusal.message, mistypedAt(['Dimmer'], SchemaAST.toEncoded(deskOptional('Dimmer', Schema.Finite).ast)));
    });
  });
});
