import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Result, Schema } from 'effect';

import { addressedInput, GenerationRefSchema, requireGenerationRef } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A generation address that adds a byte offset of its own, as an addressed input does.
 */
const OffsetInput = addressedInput({
  offset: Schema.Natural,
});

/**
 * An address whose draft id escapes its directory.
 */
const ESCAPING_ADDRESS = {
  draftId: '../other',
  requestId: 'request',
};

describe('Identifiers', () => {
  it('rejects invalid identifiers as a typed Result without throwing', () => {
    const result = requireGenerationRef(ESCAPING_ADDRESS);

    deepStrictEqual(
      result,
      Result.fail(
        ValidationError.make({
          message: 'Invalid identifier',
        }),
      ),
    );
  });

  it.effect('decodes an address into a generation reference', () => {
    return Effect.gen(function* () {
      const ref = yield* Schema.decodeEffect(GenerationRefSchema)({
        draftId: 'draft',
        requestId: 'request',
      });

      assert.deepStrictEqual(ref, {
        draftId: 'draft',
        requestId: 'request',
      });
    });
  });

  it.effect('rejects an address whose ids are not identifiers while decoding', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Schema.decodeEffect(GenerationRefSchema)(ESCAPING_ADDRESS));

      assert.instanceOf(failure, Schema.SchemaError);
    });
  });

  it.effect('decodes an address with its own fields into a reference carrying them', () => {
    return Effect.gen(function* () {
      const input = yield* Schema.decodeEffect(OffsetInput)({
        draftId: 'draft',
        offset: 4,
        requestId: 'request',
      });

      assert.deepStrictEqual(input, {
        draftId: 'draft',
        offset: 4,
        requestId: 'request',
      });
    });
  });
});
