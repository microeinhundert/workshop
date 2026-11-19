import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';
import { requireGenerationRef } from '@/shared/model/identity';

describe('Generation references', () => {
  it.effect('rejects invalid identifiers as a typed Result without throwing', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireGenerationRef('../other', 'request')));
      assertInstanceOf(failure, ValidationError);
    });
  });

  it.effect('identifies an invalid generation reference as validation failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireGenerationRef('../other', 'request')));
      assertInstanceOf(failure, ValidationError);
    });
  });
});
