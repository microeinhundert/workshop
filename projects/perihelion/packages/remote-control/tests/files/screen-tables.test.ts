import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Number, Option, pipe, Record, Result, Schema, String, Struct, Tuple } from 'effect';

import { WireScreenEffect } from '#src/shared/api/screen-effect-wire.ts';
import { WireScreenLayer } from '#src/shared/api/screen-layer-wire.ts';
import { GENERATOR_DEFAULTS } from '#src/shared/model/generator-defaults.ts';
import { ScreenEffect } from '#src/shared/model/screen-effect.ts';
import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { type StageField, StageValue } from '#src/shared/model/stage-field.ts';
import { requireStageFields, type StageStruct } from '#src/shared/model/stage-fields.ts';
import { effectDefaults, effectRanges, generatorTable, layerStarts } from '#tests/helpers/screen-tables.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';
import { requireFieldsOnce } from '#tests/helpers/struct-fields.ts';
import { wireFields, wireNames, wireNumbers } from '#tests/helpers/wire-fields.ts';
import { rangeWorded } from '#tests/helpers/wire-ranges.ts';

/**
 * The fields of a layer the client keeps for each generator, by the stage's names.
 */
const HANGS_ON_GENERATOR = ['Beats', 'Count', 'Density', 'Detail', 'Distortion', 'First', 'Glow', 'Second', 'Softness', 'Width'];

/**
 * The fields of a layer that its mask has too, by the stage's names.
 */
const OF_MASKS = ['Draw', 'DrawOrder', 'Fill', 'Level', 'Outline', 'PositionAcross', 'PositionUp', 'Reveal', 'RevealAngle', 'RevealKind', 'Rotation', 'Scale', 'Stretch', 'Trace'];

/**
 * The fields of an effect of a range of its kind's own, by the stage's names.
 */
const HANGS_ON_KIND = ['Amount', 'Angle', 'Count', 'Size'];

/**
 * Whether a default is a word, a number or a yes or no, as every one of a layer's and an effect's is.
 */
const isPlain = Schema.is(Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]));

/**
 * Every kind of effect: the client's schema beside the wire's.
 */
const EFFECTS = Array.zip<Schema.Top, Schema.Decoder<unknown>>(ScreenEffect.members, WireScreenEffect.members);

/**
 * A layer of the screens: the client's schema beside the wire's.
 */
const LAYER: StageStruct = {
  client: ScreenLayer,
  wire: WireScreenLayer,
};

/**
 * What the client says the stage takes for each field a request leaves out, none of a field it says nothing for.
 */
const fallbacksOf = (fields: readonly StageField[]) => {
  return Record.fromEntries(
    Array.flatMap(fields, ({ fallback, wireName }) => {
      return pipe(
        Option.filter(fallback, isPlain),
        Option.map((value) => {
          return Tuple.make(wireName, `${value}`);
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * The kind of an effect by the stage's name.
 */
const kindOf = (wire: Schema.Top) => {
  return Array.join(wireNames(wireFields('Probe', wire), 'Probe.Command.Kind'), ', ');
};

/**
 * The range of each number of an effect at the end of a path (`Values[]`), by the name of the field that holds it.
 */
const rangesAt = (wire: Schema.Top, end: string) => {
  return Record.fromEntries(
    Array.flatMap(wireNumbers(wireFields('Probe', wire)), ({ path, range }) => {
      const field = Array.findFirst(HANGS_ON_KIND, (name) => {
        return path === `Probe.Command.${name}.${end}`;
      });

      return Array.map(Option.toArray(field), (name) => {
        return Tuple.make(name, rangeWorded(range));
      });
    }),
  );
};

/**
 * What the client reads of every kind of effect, by the kind's name.
 */
const byKind = <Read>(read: (wire: Schema.Top) => Read) => {
  return Record.fromEntries(
    Array.map(EFFECTS, ([, wire]) => {
      return Tuple.make(kindOf(wire), read(wire));
    }),
  );
};

/**
 * The swing's range over a range as the check words it: the whole range either way.
 */
const swung = (range: string) => {
  const span = pipe(
    String.split(range, ' to '),
    Array.map(Number.parse),
    Array.getSomes,
    Array.reduce(0, (lowest, highest) => {
      return highest - lowest;
    }),
  );

  return `${-span} to ${span}`;
};

layer(NodeServices.layer)('The client against the stage’s tables of the screens’ generators and effects', (it) => {
  it.effect('gives a layer of each generator the defaults the stage gives it', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const client = Array.map(GENERATOR_DEFAULTS, ({ generator, ...values }) => {
        const texts = Record.map(values, (value) => {
          return `${value}`;
        });

        return Tuple.make(pipe(generator, String.kebabToSnake, String.snakeToPascal), Record.mapKeys(texts, String.capitalize));
      });

      const stage = Record.map(generatorTable(sources), (fields) => {
        return Struct.pick(fields, HANGS_ON_GENERATOR);
      });

      assert.lengthOf(client, 38);
      assert.deepStrictEqual(Record.fromEntries(client), stage);
    });
  });

  it.effect('gives a layer the defaults the stage gives it whatever its generator, and says none for what hangs on it', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const fields = yield* Effect.fromResult(requireFieldsOnce(LAYER));

      // The stage draws a mask from its layer's own `bIsMaskInverted`, which a request writes as the mask's
      // `bIsInverted`.
      const starts = Struct.omit(layerStarts(sources), ['Generator', 'bIsMaskInverted', ...HANGS_ON_GENERATOR]);

      assert.lengthOf(Record.keys(starts), 26);
      assert.deepStrictEqual(fallbacksOf(fields), starts);
    });
  });

  it.effect('gives a mask the defaults the stage gives a layer that shows its drawing, and leaves it upright', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const starts = layerStarts(sources);

      const fields = yield* Effect.fromResult(requireFieldsOnce(LAYER));

      const ofMask = Array.flatMap(fields, ({ value, wireName }) => {
        if (wireName !== 'Mask' || !StageValue.$is('Group')(value)) {
          return [];
        }

        return value.fields;
      });

      assert.deepStrictEqual(
        fallbacksOf(ofMask),
        Struct.assign(Struct.pick(starts, OF_MASKS), {
          bIsInverted: starts.bIsMaskInverted,
        }),
      );
    });
  });

  it.effect('gives an effect of each kind the fields its kind reads, with the stage’s defaults', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;

      const read = yield* pipe(
        Array.map(EFFECTS, ([client, wire]) => {
          return Result.map(
            requireStageFields({
              client,
              wire,
            }),
            (fields) => {
              return Tuple.make(kindOf(wire), fallbacksOf(fields));
            },
          );
        }),
        Result.all,
        Effect.fromResult,
      );

      assert.deepStrictEqual(Record.fromEntries(read), effectDefaults(sources));
    });
  });

  it.effect('holds an effect of each kind to its kind’s own ranges, its phaser and swing with it', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const stage = effectRanges(sources);

      const swings = Record.map(stage, (ranges) => {
        return Record.map(Struct.omit(ranges, ['Count']), swung);
      });

      assert.deepStrictEqual(
        [
          byKind((wire) => {
            return rangesAt(wire, 'Values[]');
          }),
          byKind((wire) => {
            return rangesAt(wire, 'Phaser.Steps[].Value');
          }),
          byKind((wire) => {
            return rangesAt(wire, 'Swing.Steps[].Value');
          }),
        ],
        [stage, stage, swings],
      );
    });
  });
});
