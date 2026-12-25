import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { missingAt, mistypedAt, refusalAt, unexpectedAt } from '#src/shared/lib/schema-issues.ts';

/**
 * A schema whose fields each fail in one of the ways the helpers word.
 */
const Settings = Schema.Struct({
  even: Schema.Finite.check(
    Schema.makeFilter((value) => {
      if (value % 2 === 0) {
        return true;
      }

      return 'must be even';
    }),
  ),
  name: Schema.String,
  ratio: Schema.Finite.check(
    Schema.isBetween({
      maximum: 1,
      minimum: 0,
    }),
  ),
});

/**
 * The message of the error decoding the input as `Settings` fails with.
 */
const messageOf = (input: Schema.Json) => {
  return Schema.decodeUnknownEffect(Settings)(input).pipe(
    Effect.flip,
    Effect.map(({ message }) => {
      return message;
    }),
  );
};

/**
 * Input that is valid but for the one field a test spoils.
 */
const VALID = {
  even: 2,
  name: 'name',
  ratio: 0.5,
};

describe('Schema issue wording', () => {
  it.effect("words a check's own refusal as Effect words the error of a decoding", () => {
    return Effect.gen(function* () {
      const message = yield* messageOf({
        ...VALID,
        even: 3,
      });

      assert.strictEqual(message, refusalAt(['even'], 'must be even'));
    });
  });

  it.effect('words a value outside what a check expects as Effect words the error of a decoding', () => {
    return Effect.gen(function* () {
      const message = yield* messageOf({
        ...VALID,
        ratio: 5,
      });

      assert.strictEqual(message, unexpectedAt(['ratio'], 'a value between 0 and 1'));
    });
  });

  it.effect('words a missing key as Effect words the error of a decoding', () => {
    return Effect.gen(function* () {
      const message = yield* messageOf({
        even: 2,
        ratio: 0.5,
      });

      assert.strictEqual(message, missingAt(['name']));
    });
  });

  it.effect('words a value of the wrong type as Effect words the error of a decoding', () => {
    return Effect.gen(function* () {
      const message = yield* messageOf({
        ...VALID,
        name: 3,
      });

      assert.strictEqual(message, mistypedAt(['name'], Schema.String.ast));
    });
  });
});
