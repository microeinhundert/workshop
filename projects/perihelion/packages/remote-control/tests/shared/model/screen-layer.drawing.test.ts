import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Struct } from 'effect';

import { ScreensCommand } from '#src/shared/model/screens-command.ts';

/**
 * Reads a command of the screens as an application gives it.
 */
const decodeScreens = Schema.decodeUnknownEffect(ScreensCommand);

/**
 * Reads the fields of an object from its JSON text; one that is none is a broken fixture, so a defect.
 */
const readFields = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject))(text).pipe(Effect.orDie);
};

/**
 * Why the client refuses a use of one layer with the fields given beside its name.
 */
const refusalOfLayer = (fields: Schema.JsonObject) => {
  const layer = Struct.assign(
    {
      name: 'Logo',
    },
    fields,
  );

  return Effect.flip(
    decodeScreens({
      uses: [
        {
          layers: [layer],
        },
      ],
    }),
  ).pipe(
    Effect.map(({ message }) => {
      return message;
    }),
  );
};

/**
 * A use of a preset whose override changes the elements of the ids given.
 */
const overridingElements = (ids: readonly string[]) => {
  return {
    uses: [
      {
        overrides: [
          {
            drawing: 'Crest',
            elements: Array.map(ids, (id) => {
              return {
                id,
              };
            }),
            name: 'Logo',
          },
        ],
        preset: 'House',
      },
    ],
  };
};

/**
 * Fields of a layer that shows a drawing the client refuses, each with what is wrong with it, a part of the path its
 * failure names and what it says there.
 */
const REFUSED_FIELDS = [
  { field: '["layers"][0]["drawing"]', given: '{"generator": "drawing"}', problem: 'names the drawing it shows', wrong: 'the generator drawing and no drawing' },
  { field: '["layers"][0]["drawing"]', given: '{"generator": "rings", "drawing": "Logo"}', problem: 'only the generator drawing', wrong: 'a drawing another generator does not read' },
  { field: '["drawing"]', given: '{"generator": "drawing", "drawing": "1st"}', problem: 'a letter', wrong: 'a name the stage does not take' },
  { field: '["paint"]', given: '{"generator": "drawing", "drawing": "Logo", "paint": "red"}', problem: 'luminance', wrong: 'a paint there is not' },
  { field: '["draw"]', given: '{"generator": "drawing", "drawing": "Logo", "draw": 1.1}', problem: '0 to 1', wrong: 'more than the whole line' },
  { field: '["outline"]', given: '{"generator": "drawing", "drawing": "Logo", "outline": 21}', problem: '0 to 20', wrong: 'an outline too wide' },
  { field: '["revealAngle"]', given: '{"generator": "drawing", "drawing": "Logo", "revealAngle": 361}', problem: '-360 to 360', wrong: 'an angle past a whole turn' },
  { field: '["trace"]["values"]', given: '{"generator": "drawing", "drawing": "Logo", "trace": {"values": [0, 1]}}', problem: 'at most 1', wrong: 'two values of one picture' },
  { field: '["elements"][0]["id"]', given: '{"generator": "drawing", "drawing": "Logo", "elements": [{"level": 0}]}', problem: 'Missing key', wrong: 'an element without its id' },
  { field: '["elements"][0]["id"]', given: '{"generator": "drawing", "drawing": "Logo", "elements": [{"id": ""}]}', problem: '1 to 128 characters', wrong: 'an empty id' },
  { field: '["elements"][1]["id"]', given: '{"generator": "drawing", "drawing": "Logo", "elements": [{"id": "ring"}, {"id": "ring"}]}', problem: 'ring', wrong: 'one element twice' },
  { field: '["elements"][0]["level"]', given: '{"generator": "drawing", "drawing": "Logo", "elements": [{"id": "ring", "level": 2}]}', problem: '0 to 1', wrong: 'an element brighter than full' },
];

describe('What a layer does with a drawing', () => {
  it.effect.each(REFUSED_FIELDS)('refuses $wrong, naming the field', ({ field, given, problem }) => {
    return Effect.gen(function* () {
      const fields = yield* readFields(given);
      const message = yield* refusalOfLayer(fields);

      assert.include(message, field);
      assert.include(message, problem);
    });
  });

  it.effect('refuses more elements than a layer changes, and in an override one element twice, but takes two whose ids differ in a capital', () => {
    return Effect.gen(function* () {
      const many = yield* refusalOfLayer({
        drawing: 'Logo',
        elements: Array.makeBy(33, (index) => {
          return {
            id: `ring-${index}`,
          };
        }),
        generator: 'drawing',
      });

      const twins = yield* Effect.flip(decodeScreens(overridingElements(['ring', 'ring'])));
      const { uses } = yield* decodeScreens(overridingElements(['ring', 'Ring']));

      assert.match(many, /at most 32[\s\S]*\["elements"\]/u);
      assert.include(twins.message, '["overrides"][0]["elements"][1]["id"]');
      assert.lengthOf(uses, 1);
    });
  });
});
