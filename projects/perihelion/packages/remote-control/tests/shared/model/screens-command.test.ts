import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Struct } from 'effect';

import { CycleBeats, LayerName, SegmentCount } from '#src/shared/model/screen-measures.ts';
import { ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';

/**
 * Reads a command of the screens as an application gives it.
 */
const decodeScreens = Schema.decodeUnknownEffect(ScreensCommand);

/**
 * Reads the screen presets an application stores.
 */
const decodePresets = Schema.decodeUnknownEffect(ScreenPresetsCommand);

/**
 * Reads the fields of an object from its JSON text; one that is none is a broken fixture, so a defect.
 */
const readFields = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject))(text).pipe(Effect.orDie);
};

/**
 * Why the client refuses the uses of a command.
 */
const refusalOfUses = (uses: readonly Schema.JsonObject[]) => {
  return Effect.flip(
    decodeScreens({
      uses,
    }),
  ).pipe(
    Effect.map(({ message }) => {
      return message;
    }),
  );
};

/**
 * A layer of a name.
 */
const layerOf = (name: string) => {
  return {
    generator: 'rings',
    name,
  };
};

/**
 * Why the client refuses a layer with fields given beside its name and its generator.
 */
const refusalOfLayer = (fields: Schema.JsonObject) => {
  return refusalOfUses([
    {
      layers: [Struct.assign(layerOf('Rings'), fields)],
    },
  ]);
};

/**
 * A name of its own for each entry of a list.
 */
const nameAt = (index: number) => {
  return `Layer ${index}`;
};

/**
 * Uses the client refuses, each with what is wrong with it, a
 * part of the path its failure names and what it says there.
 */
const REFUSED_USES = [
  { field: '["uses"][0]', problem: '', use: '{"surfaces": "wall"}', wrong: 'neither a preset nor layers' },
  { field: '["uses"][0]', problem: 'no such field', use: '{"preset": "House", "layers": [{"generator": "rings", "name": "Rings"}]}', wrong: 'a preset beside layers' },
  { field: '["layers"]', problem: 'at least 1', use: '{"layers": []}', wrong: 'no layer' },
  { field: '["layers"][1]["name"]', problem: 'rings', use: '{"layers": [{"generator": "rings", "name": "Rings"}, {"generator": "lines", "name": "rings"}]}', wrong: 'two layers of one name' },
  { field: '["overrides"][1]["name"]', problem: 'RINGS', use: '{"preset": "House", "overrides": [{"name": "Rings"}, {"name": "RINGS"}]}', wrong: 'two overrides of one layer' },
  { field: '["name"]', problem: 'Missing key', use: '{"layers": [{"generator": "rings"}]}', wrong: 'a layer without a name' },
  { field: '["generator"]', problem: 'Missing key', use: '{"layers": [{"name": "Rings"}]}', wrong: 'a layer without a generator' },
  { field: '["name"]', problem: 'a letter', use: '{"layers": [{"generator": "rings", "name": "1st"}]}', wrong: 'a name the stage does not take' },
];

/**
 * Fields of a layer the client refuses, each with what is wrong with
 * it, a part of the path its failure names and what it says there.
 */
const REFUSED_FIELDS = [
  { field: '["palette"]', given: '{"palette": []}', problem: 'at least 1', wrong: 'a palette without a colour' },
  { field: '["palette"][0]', given: '{"palette": [{"red": 0, "green": 0, "blue": 1, "preset": "Key"}]}', problem: 'no such field', wrong: 'a colour by its channels and a preset' },
  { field: '["width"]["values"]', given: '{"width": {"values": [0, 1]}}', problem: 'at most 1', wrong: 'two values of one picture' },
  { field: '["phases"]', given: '{"width": {"phaser": {"phases": [0, 360], "steps": [{"value": 0}, {"value": 1}]}}}', problem: 'at most 1', wrong: 'two phases of one picture' },
  { field: '["beats"]', given: '{"beats": 0.1}', problem: '0.25 to 4500', wrong: 'beats under a quarter' },
  { field: '["segments"]', given: '{"segments": 1}', problem: '2 to 24', wrong: 'one segment' },
  { field: '["effects"][0]', given: '{"effects": [{"amount": 1}]}', problem: '', wrong: 'an effect of no kind' },
  { field: '["amount"]', given: '{"effects": [{"kind": "warp", "amount": 3}]}', problem: '0 to 2', wrong: 'an amount past what the kind takes' },
  { field: '["angle"]', given: '{"effects": [{"angle": 361, "kind": "glitch"}]}', problem: '-360 to 360', wrong: 'an angle past a whole turn' },
  { field: '["angle"]', given: '{"effects": [{"angle": -361, "kind": "split"}]}', problem: '-360 to 360', wrong: 'an angle past a whole turn back' },
  { field: '["size"]', given: '{"effects": [{"kind": "pixelate", "size": 2}]}', problem: '0.01 to 1', wrong: 'a size past what the kind takes' },
  { field: '["count"]', given: '{"effects": [{"kind": "echo", "count": 1}]}', problem: '2 to 8', wrong: 'a count under what the kind takes' },
];

describe('What a command of the screens takes', () => {
  it.effect.each(REFUSED_USES)('refuses a use with $wrong, naming the field', ({ field, problem, use }) => {
    return Effect.gen(function* () {
      const given = yield* readFields(use);
      const message = yield* refusalOfUses([given]);

      assert.include(message, field);
      assert.include(message, problem);
    });
  });

  it.effect.each(REFUSED_FIELDS)('refuses a layer with $wrong, naming the field', ({ field, given, problem }) => {
    return Effect.gen(function* () {
      const fields = yield* readFields(given);
      const message = yield* refusalOfLayer(fields);

      assert.include(message, field);
      assert.include(message, problem);
    });
  });

  it.effect('refuses more uses, overrides and layers than the stage takes, naming the list', () => {
    return Effect.gen(function* () {
      const preset = {
        preset: 'House',
      };

      const uses = yield* refusalOfUses(Array.replicate(preset, 40));

      const overrides = yield* refusalOfUses([
        {
          ...preset,
          overrides: Array.makeBy(17, (index) => {
            return {
              name: nameAt(index),
            };
          }),
        },
      ]);

      const layers = yield* refusalOfUses([
        {
          layers: Array.makeBy(5, (index) => {
            return layerOf(nameAt(index));
          }),
        },
      ]);

      assert.match(uses, /at most 39[\s\S]*\["uses"\]/u);
      assert.match(overrides, /at most 16[\s\S]*\["overrides"\]/u);
      assert.match(layers, /at most 4[\s\S]*\["layers"\]/u);
    });
  });

  it.effect('refuses more colours and effects than a layer takes, naming the list', () => {
    return Effect.gen(function* () {
      const palette = yield* refusalOfLayer({
        palette: Array.replicate(
          {
            preset: 'Key',
          },
          6,
        ),
      });

      const effects = yield* refusalOfLayer({
        effects: Array.replicate(
          {
            kind: 'invert',
          },
          5,
        ),
      });

      assert.match(palette, /at most 5[\s\S]*\["palette"\]/u);
      assert.match(effects, /at most 4[\s\S]*\["effects"\]/u);
    });
  });

  it.effect('refuses a preset of two layers of one name, and one of none', () => {
    return Effect.gen(function* () {
      const twins = yield* readFields('{"presets": [{"name": "House", "layers": [{"generator": "rings", "name": "Rings"}, {"generator": "rings", "name": "RINGS"}]}]}');
      const empty = yield* readFields('{"presets": [{"name": "House", "layers": []}]}');
      const twinsRefusal = yield* Effect.flip(decodePresets(twins));
      const emptyRefusal = yield* Effect.flip(decodePresets(empty));

      assert.include(twinsRefusal.message, '["layers"][1]["name"]');
      assert.include(emptyRefusal.message, 'at least 1');
    });
  });

  it.effect('takes a layer that stands still, one without a kaleidoscope and an override beside layers of the use’s own', () => {
    return Effect.gen(function* () {
      const command = ScreensCommand.make({
        uses: [
          {
            layers: [
              {
                beats: CycleBeats.make(0),
                generator: 'rings',
                name: LayerName.make('Rings'),
                segments: SegmentCount.make(0),
              },
            ],
            overrides: [
              {
                name: LayerName.make('Rings'),
                segments: SegmentCount.make(6),
              },
            ],
          },
        ],
      });

      const read = yield* decodeScreens({
        uses: [
          {
            layers: [
              {
                beats: 0,
                generator: 'rings',
                name: 'Rings',
                segments: 0,
              },
            ],
            overrides: [
              {
                name: 'Rings',
                segments: 6,
              },
            ],
          },
        ],
      });

      assert.deepStrictEqual(read, command);
    });
  });
});
