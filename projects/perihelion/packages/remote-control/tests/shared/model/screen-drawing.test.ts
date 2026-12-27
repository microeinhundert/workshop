import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Schema, String, Struct } from 'effect';

import { ScreenDrawingRemoval, ScreenDrawingsCommand } from '#src/shared/model/screen-drawing.ts';
import { MOST_SVG_CHARACTERS } from '#src/shared/model/screen-lists.ts';

/**
 * Reads the drawings an application stores.
 */
const decodeDrawings = Schema.decodeUnknownEffect(ScreenDrawingsCommand);

/**
 * Reads the fields of an object from its JSON text; one that is none is a broken fixture, so a defect.
 */
const readFields = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject))(text).pipe(Effect.orDie);
};

/**
 * Why the client refuses to store drawings.
 */
const refusalOfDrawings = (drawings: readonly Schema.JsonObject[]) => {
  return Effect.flip(
    decodeDrawings({
      drawings,
    }),
  ).pipe(
    Effect.map(({ message }) => {
      return message;
    }),
  );
};

/**
 * A drawing of a name.
 */
const drawingOf = (name: string) => {
  return {
    name,
    svg: '<svg/>',
  };
};

/**
 * Drawings the client refuses to store, each with what is wrong with it, a part of the path its failure names and what
 * it says there.
 */
const REFUSED_DRAWINGS = [
  { drawing: '{"name": "1st", "svg": "<svg/>"}', field: '["name"]', problem: 'a letter', wrong: 'a name the stage does not take' },
  { drawing: '{"svg": "<svg/>"}', field: '["name"]', problem: 'Missing key', wrong: 'no name' },
  { drawing: '{"name": "Logo"}', field: '["svg"]', problem: 'Missing key', wrong: 'no text' },
  { drawing: '{"name": "Logo", "svg": ""}', field: '["svg"]', problem: '1 to 262144 characters', wrong: 'an empty text' },
];

describe('What a command of drawings takes', () => {
  it.effect.each(REFUSED_DRAWINGS)('refuses to store one with $wrong, naming the field', ({ drawing, field, problem }) => {
    return Effect.gen(function* () {
      const given = yield* readFields(drawing);
      const message = yield* refusalOfDrawings([given]);

      assert.include(message, `["drawings"][0]${field}`);
      assert.include(message, problem);
    });
  });

  it.effect('takes a text as long as the stage does, and refuses one of a character more without repeating it', () => {
    return Effect.gen(function* () {
      const longest = Struct.assign(drawingOf('Logo'), {
        svg: pipe('x', String.repeat(MOST_SVG_CHARACTERS)),
      });

      const { drawings } = yield* decodeDrawings({
        drawings: [longest],
      });

      const message = yield* refusalOfDrawings([
        Struct.assign(longest, {
          svg: String.concat(longest.svg, 'x'),
        }),
      ]);

      assert.lengthOf(drawings, 1);
      assert.include(message, '1 to 262144 characters');
      assert.isBelow(String.length(message), 1000);
    });
  });

  it.effect('refuses no drawing, five of them, and two of one name, capitals aside', () => {
    return Effect.gen(function* () {
      const none = yield* refusalOfDrawings([]);

      const five = yield* refusalOfDrawings(
        Array.makeBy(5, (index) => {
          return drawingOf(`Logo ${index}`);
        }),
      );

      const twins = yield* refusalOfDrawings([drawingOf('Logo'), drawingOf('LOGO')]);

      assert.match(none, /at least 1[\s\S]*\["drawings"\]/u);
      assert.match(five, /at most 4[\s\S]*\["drawings"\]/u);
      assert.include(twins, '["drawings"][1]["name"]');
      assert.include(twins, 'LOGO');
    });
  });

  it.effect('refuses to remove one by a name the stage does not take', () => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(
        Schema.decodeEffect(ScreenDrawingRemoval)({
          names: ['Logo', '1st'],
        }),
      );

      assert.include(message, '["names"][1]');
    });
  });
});
