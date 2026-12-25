import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Result, Schema } from 'effect';

import { failure } from '#src/shared/model/diagnostic.ts';
import { requireFields, requireObject, requireOptional, requireOptionalObject, requireValue, valueAs } from '#src/shared/model/json-shape.ts';

/**
 * The diagnostic a value that does not fit is reported with.
 */
const wrong = failure('wrong', 'file.json', 'must fit');

/**
 * Reports an issue by its path, so a test reads the path it came from.
 */
const reportPath = (path: readonly string[]) => {
  return failure(`at_${Array.join(path, '.')}`, 'file.json', 'must fit');
};

/**
 * The codes of the diagnostics of a failed decoding.
 */
const failedCodes = (
  result: Result.Result<
    unknown,
    readonly {
      readonly code: string;
    }[]
  >,
) => {
  return Result.match(result, {
    onFailure: Array.map((diagnostic) => {
      return diagnostic.code;
    }),
    onSuccess: Function.constant([]),
  });
};

describe('json shape', () => {
  const checkFields = requireFields(
    Schema.Struct({
      first: Schema.optionalKey(Schema.Boolean),
      second: Schema.optionalKey(Schema.Boolean),
      third: Schema.optionalKey(Schema.Boolean),
    }),
  );

  /**
   * Checks a value against the three flags, reporting each issue by its path.
   */
  const fields = (value: Schema.Json) => {
    return checkFields(value, reportPath);
  };

  it('reports every issue of an object at its path', () => {
    const codes = failedCodes(
      fields({
        first: 1,
        second: true,
        third: 'text',
      }),
    );

    assert.deepStrictEqual(codes, ['at_first', 'at_third']);
  });

  it('accepts an object that fits', () => {
    assert.isTrue(
      Result.isSuccess(
        fields({
          second: false,
        }),
      ),
    );
  });

  it('reports a value that is no object', () => {
    assert.deepStrictEqual(failedCodes(fields('text')), ['at_']);
  });

  it('gives the one diagnostic for a value that does not fit', () => {
    const text = requireValue(Schema.String);

    assert.deepStrictEqual(text('text', wrong), Result.succeed('text'));
    assert.deepStrictEqual(text(1, wrong), Result.fail(wrong));
  });

  it('tells objects from arrays, null and text', () => {
    assert.isTrue(Result.isSuccess(requireObject({}, wrong)));
    assert.deepStrictEqual(requireObject([], wrong), Result.fail(wrong));
    assert.deepStrictEqual(requireObject(null, wrong), Result.fail(wrong));
    assert.deepStrictEqual(requireObject('text', wrong), Result.fail(wrong));
  });

  it('narrows an object without rebuilding it, so its keys keep the order of the input', () => {
    const mapping = {
      alpha: 2,
      zeta: 1,
    };

    assert.strictEqual(Result.getOrThrow(requireObject(mapping, wrong)), mapping);
    assert.strictEqual(Option.getOrThrow(valueAs(Schema.JsonObject)(mapping)), mapping);
  });

  it('treats an absent optional value as none and checks a given one', () => {
    const flag = requireOptional(Schema.Boolean);

    assert.deepStrictEqual(flag(Option.none(), wrong), Result.succeed(Option.none()));
    assert.deepStrictEqual(flag(Option.some(true), wrong), Result.succeed(Option.some(true)));
    assert.deepStrictEqual(requireOptionalObject(Option.some([]), wrong), Result.fail(wrong));
  });

  it('reads a value as a schema or none', () => {
    const letter = valueAs(Schema.Literals(['a', 'b']));

    assert.deepStrictEqual(letter('a'), Option.some('a'));
    assert.deepStrictEqual(letter('c'), Option.none());
  });
});
