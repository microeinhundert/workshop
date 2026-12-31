import { assert, describe, it } from '@effect/vitest';
import { StageColour } from '@microeinhundert/perihelion-remote-control';
import { NO_SUCH_FIELD } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Effect, Schema, SchemaIssue } from 'effect';

import { type Telling, toldIssue } from '#src/shared/model/told-issue.ts';

/**
 * A list that one check refuses for each of its numbers.
 */
const NoNumbers = Schema.Array(Schema.Finite).check(
  Schema.makeFilter((numbers: readonly number[]) => {
    return Array.map(numbers, (_number, index) => {
      return {
        issue: 'refused',
        path: [index],
      };
    });
  }),
);

/**
 * The refusals of an issue.
 */
const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * What is told of the failure of a decoding.
 */
const toldOf = <Document>(decoding: Effect.Effect<Document, Schema.SchemaError>, telling: Telling) => {
  return Effect.map(Effect.flip(decoding), ({ issue }) => {
    return formatIssues(toldIssue(issue, telling)).issues;
  });
};

/**
 * How many refusals of the three are told.
 */
interface Told {
  readonly count: number;
  readonly telling: Telling;
}

describe('What is told of an issue', () => {
  it.effect.each<Told>([
    {
      count: 3,
      telling: 'every',
    },
    {
      count: 1,
      telling: 'first',
    },
  ])('has $count of the 3 refusals of one check where it tells $telling', ({ count, telling }) => {
    return Effect.gen(function* () {
      const told = yield* toldOf(Schema.decodeEffect(NoNumbers)([1, 2, 3]), telling);

      assert.strictEqual(told.length, count);
      assert.deepStrictEqual(told[0]?.path, [0]);
    });
  });

  it.effect('has the form that a value means where it tells the first', () => {
    return Effect.gen(function* () {
      const decoding = Schema.decodeEffect(StageColour)({
        preset: '',
      });

      const told = yield* toldOf(decoding, 'first');

      assert.strictEqual(told.length, 1);
      assert.deepStrictEqual(told[0]?.path, ['preset']);
      assert.notStrictEqual(told[0]?.message, NO_SUCH_FIELD);
    });
  });

  it.effect('has each form of a choice where a value has fields of both', () => {
    return Effect.gen(function* () {
      const decoding = Schema.decodeUnknownEffect(StageColour, {
        errors: 'all',
      })({
        blue: 1,
        green: 1,
        preset: 'Ice',
        red: 1,
      });

      const told = yield* toldOf(decoding, 'every');

      assert.strictEqual(told.length, 4);
    });
  });
});
