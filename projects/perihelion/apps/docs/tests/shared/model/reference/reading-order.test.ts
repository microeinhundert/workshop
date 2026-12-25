import { assert, describe, it } from '@effect/vitest';
import { placedFields, requireStageFields, STAGE_FUNCTIONS, type StageField, StageValue } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Option, pipe, Result } from 'effect';

import { byHeadTopic, inReadingOrder } from '#src/shared/model/reference/reading-order.ts';

/**
 * The fields of every command and answer of the stage, those below a group included.
 */
const stageFields = pipe(
  STAGE_FUNCTIONS,
  Array.flatMap(({ answers, takes }) => {
    return [...Option.toArray(takes), ...Option.toArray(answers)];
  }),
  Array.map(requireStageFields),
  Result.all,
  Effect.fromResult,
  Effect.map((structs) => {
    return Array.map(placedFields(Array.flatten(structs), ''), ({ field }) => {
      return field;
    });
  }),
);

/**
 * The fields of the names given, in reading order.
 */
const fieldsNamed = (names: readonly string[]) => {
  return Effect.map(stageFields, (fields) => {
    return Array.filter(inReadingOrder(fields), ({ name }) => {
      return Array.contains(names, name);
    });
  });
};

/**
 * A field the stage does not have, which therefore has no place in the reading order.
 */
const UNPLACED: StageField = {
  description: 'A field of no command.',
  fallback: Option.none(),
  isRepeated: false,
  name: 'unplaced',
  value: StageValue.Text({
    pattern: Option.none(),
  }),
  wireName: 'Unplaced',
};

// Not held here: which of two placed fields comes first and the topic of a channel no case names, which are a matter of
// taste, and a name in the order no field has any more, which places nothing.
describe('the reading order of the reference', () => {
  it.effect('has a place for every field of the stage: one without a place, first in the list, comes last', () => {
    return Effect.gen(function* () {
      const fields = yield* stageFields;

      // Fields without a place keep the order they came in, so any other one the order lacks would follow this one.
      const last = Array.last(inReadingOrder([UNPLACED, ...fields]));

      assert.deepStrictEqual(last, Option.some(UNPLACED));
    });
  });

  it.effect('gives a moving head’s channels topic by topic, and nothing for the fields of a truss', () => {
    return Effect.gen(function* () {
      const channels = yield* fieldsNamed(['zoom', 'pan', 'moveSpeed']);
      const others = yield* fieldsNamed(['travel', 'zoom']);

      const topics = Option.map(byHeadTopic(channels), (groups) => {
        return Array.map(groups, ([topic]) => {
          return topic;
        });
      });

      assert.deepStrictEqual(topics, Option.some(['Position', 'Beam']));
      assert.deepStrictEqual(byHeadTopic(others), Option.none());
    });
  });
});
