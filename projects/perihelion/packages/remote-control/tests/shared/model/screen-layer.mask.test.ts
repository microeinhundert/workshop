import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';

/**
 * Reads a layer of a picture from its JSON text.
 */
const readLayer = Schema.decodeEffect(Schema.fromJsonString(ScreenLayer));

/**
 * Reads what a use changes in a layer from its JSON text.
 */
const readOverride = Schema.decodeEffect(Schema.fromJsonString(ScreenOverride));

/**
 * Writes a layer of a picture as its JSON text.
 */
const writeLayer = Schema.encodeEffect(Schema.fromJsonString(ScreenLayer));

/**
 * Reads any JSON text.
 */
const readJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Layers with a mask, each with what draws the layer.
 */
const TAKEN = [
  {
    text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "isInverted": true, "level": 0.5, "positionAcross": -1, "positionUp": 0.5, "scale": 1.2, "stretch": 2, "rotation": 45, "draw": {"phaser": {"steps": [{"value": 0}, {"value": 1}]}}, "drawOrder": "in-turn", "trace": 0.2, "outline": 2, "fill": 0, "reveal": 0.7, "revealKind": "from-centre", "revealAngle": 90, "effects": [{"kind": "glitch"}, {"kind": "echo", "count": 2}]}}',
    wearer: 'a pattern',
  },
  {
    text: '{"name": "Mark", "generator": "drawing", "drawing": "Logo", "mask": {"drawing": "Crest"}}',
    wearer: 'a drawing',
  },
];

/**
 * Layers whose mask the client refuses, each with what is wrong with it, a part of the path its failure names and what
 * it says there.
 */
const REFUSED = [
  { field: '["mask"]["drawing"]', problem: 'Missing key', text: '{"name": "Haze", "generator": "plasma", "mask": {}}', wrong: 'no drawing' },
  { field: '["mask"]["drawing"]', problem: 'a letter', text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "1st"}}', wrong: 'a name the stage does not take' },
  { field: '["mask"]["level"]', problem: '0 to 1', text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "level": 1.1}}', wrong: 'more than all of it' },
  {
    field: '["mask"]["scale"]["values"]',
    problem: 'at most 1',
    text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "scale": {"values": [1, 2]}}}',
    wrong: 'two values of one picture',
  },
  { field: '["mask"]["isInverted"]', problem: 'boolean', text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "isInverted": 1}}', wrong: 'a number for a yes' },
  {
    field: '["mask"]["effects"][1]',
    problem: 'zoom-pulse',
    text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "effects": [{"kind": "echo"}, {"kind": "hue-shift"}]}}',
    wrong: 'an effect that only changes colours',
  },
  {
    field: '["mask"]["effects"][0]',
    problem: 'zoom-pulse',
    text: '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "effects": [{"kind": "split"}]}}',
    wrong: 'a split',
  },
];

describe('A mask of a layer', () => {
  it.effect.each(TAKEN)('is taken on $wearer, every field of it', ({ text }) => {
    return Effect.gen(function* () {
      const layer = yield* readLayer(text);
      const written = yield* Effect.flatMap(writeLayer(layer), readJson);
      const given = yield* readJson(text);

      assert.deepStrictEqual(written, given);
    });
  });

  it.effect.each(REFUSED)('is refused with $wrong, naming the field', ({ field, problem, text }) => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(readLayer(text));

      assert.include(message, field);
      assert.include(message, problem);
    });
  });

  it.effect('may leave its drawing out in an override, which changes the one the layer has', () => {
    return Effect.gen(function* () {
      const { mask } = yield* readOverride('{"name": "Haze", "mask": {"level": 0.5}}');

      assert.deepStrictEqual(mask, {
        level: Level.make(0.5),
      });
    });
  });
});
