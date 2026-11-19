import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Schema } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';
import { addressedInput, GenerationRefWire, requireGenerationRef } from '@/shared/model/identity';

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

  it.effect('decodes a snake_case address into a generation reference', () => {
    return Effect.gen(function* () {
      const ref = yield* Schema.decodeEffect(GenerationRefWire)({ draft_id: 'draft', request_id: 'request' });
      deepStrictEqual(ref, { draftId: 'draft', requestId: 'request' });
    });
  });

  it.effect('rejects an address whose ids are not identifiers while decoding', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Schema.decodeEffect(GenerationRefWire)({ draft_id: '../other', request_id: 'request' }));
      assertInstanceOf(failure, Schema.SchemaError);
    });
  });

  it.effect('decodes an address with its own fields into a reference carrying them', () => {
    return Effect.gen(function* () {
      const input = yield* Schema.decodeEffect(OffsetInput)({ draft_id: 'draft', offset: 4, request_id: 'request' });
      deepStrictEqual(input, { draftId: 'draft', offset: 4, requestId: 'request' });
    });
  });
});
