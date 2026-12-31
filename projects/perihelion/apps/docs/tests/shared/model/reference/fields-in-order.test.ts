import { assert, describe, it } from '@effect/vitest';
import { placedFields, requireStageFields, STAGE_FUNCTIONS, type StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Option, pipe, Result, String } from 'effect';

import { inReadingOrder } from '#src/shared/model/reference/fields-in-order.ts';

/**
 * The fields of every command and answer of the stage at their paths, those below a group included.
 */
const placedStageFields = pipe(
  STAGE_FUNCTIONS,
  Array.flatMap(({ answers, takes }) => {
    return [...Option.toArray(takes), ...Option.toArray(answers)];
  }),
  Array.map(requireStageFields),
  Result.all,
  Effect.fromResult,
  Effect.map((structs) => {
    return placedFields(Array.flatten(structs), '');
  }),
);

/**
 * A field the stage does not have, which therefore has no place in the reading order.
 */
const UNPLACED: StageField = {
  description: 'A field of no command.',
  fallback: Option.none(),
  isRepeated: false,
  name: 'unplaced',
  value: StageValue.Text({
    least: Option.none(),
    most: Option.none(),
    pattern: Option.none(),
  }),
  wireName: 'Unplaced',
};

// Not held here: which of two placed fields comes first, which is a matter of
// taste, and a name in the order no field has any more, which places nothing.
describe('the reading order of the reference', () => {
  it.effect('reads how far a framing blade is pushed in before its angle, whose name an effect of the screens has too', () => {
    return Effect.gen(function* () {
      const fields = yield* placedStageFields;

      const blade = Array.filter(fields, ({ path }) => {
        return Option.isSome(String.match(path, /\.Fixtures\[\]\.Parameters\.Framing\[\]\.\w+$/u));
      });

      const names = pipe(
        blade,
        Array.map(({ field }) => {
          return field;
        }),
        inReadingOrder,
        Array.map(({ wireName }) => {
          return wireName;
        }),
      );

      assert.deepStrictEqual(names, ['Insertion', 'Angle']);
    });
  });

  it.effect('has a place for every field of the stage: one without a place, first in the list, comes last', () => {
    return Effect.gen(function* () {
      const placed = yield* placedStageFields;

      const fields = Array.map(placed, ({ field }) => {
        return field;
      });

      // Fields without a place keep the order they came in, so any other one the order lacks would follow this one.
      const last = Array.last(inReadingOrder([UNPLACED, ...fields]));

      assert.deepStrictEqual(last, Option.some(UNPLACED));
    });
  });
});
