import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { addressedInput, GenerationRefSchema, requireGenerationRef } from '@/shared/model/identifiers';
import { ValidationError } from '@/shared/model/studio-failures';

/**
 * A generation address that adds a byte offset, as the result chunk tool takes it.
 */
const OffsetInput = addressedInput({ offset: Schema.Natural });

describe('Generation references', () => {
  it.effect('rejects invalid identifiers as a typed Result without throwing', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireGenerationRef({ draftId: '../other', requestId: 'request' })));
      assertInstanceOf(failure, ValidationError);
    });
  });

  it.effect('decodes an address into a generation reference', () => {
    return Effect.gen(function* () {
      const ref = yield* Schema.decodeEffect(GenerationRefSchema)({ draftId: 'draft', requestId: 'request' });
      deepStrictEqual(ref, { draftId: 'draft', requestId: 'request' });
    });
  });

  it.effect('rejects an address whose ids are not identifiers while decoding', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Schema.decodeEffect(GenerationRefSchema)({ draftId: '../other', requestId: 'request' }));
      assertInstanceOf(failure, Schema.SchemaError);
    });
  });

  it.effect('decodes an address with its own fields into a reference carrying them', () => {
    return Effect.gen(function* () {
      const input = yield* Schema.decodeEffect(OffsetInput)({ draftId: 'draft', offset: 4, requestId: 'request' });
      deepStrictEqual(input, { draftId: 'draft', offset: 4, requestId: 'request' });
    });
  });
});
