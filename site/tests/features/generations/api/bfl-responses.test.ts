import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Option, Schema } from 'effect';

import { BflObservationSchema } from '@/features/generations/api/bfl-responses';
import { ProviderObservationSchema } from '@/features/generations/model/provider-outcome';

/**
 * Decodes a `get_result` answer through the adapter's response schema.
 */
const decodeObservation = Schema.decodeUnknownEffect(BflObservationSchema);

describe('BFL status answer', () => {
  it.effect.each([
    ['as null', { details: null, id: 'bfl-test', preview: null, progress: null, result: null, status: 'Pending' }],
    ['left out', { status: 'Pending' }],
  ] as const)('reads result, progress and details reported %s as none', ([, answer]) => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation(answer);
      deepStrictEqual(observation, ProviderObservationSchema.make({ status: 'Pending' }));
    });
  });

  it.effect('reads the delivered sample of a finished job', () => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation({ details: null, preview: null, progress: null, result: { sample: 'https://delivery.bfl.ai/result.png' }, status: 'Ready' });
      deepStrictEqual(observation.result, Option.some({ sample: 'https://delivery.bfl.ai/result.png' }));
    });
  });

  it.effect.each([
    ['a null error', { error: null }, Option.some({ error: null })],
    ['no error', {}, Option.some({})],
    ['an error', { error: 'Provider task failed' }, Option.some({ error: 'Provider task failed' })],
  ] as const)('reads failure details with %s', ([, details, expected]) => {
    return Effect.gen(function* () {
      deepStrictEqual((yield* decodeObservation({ details, status: 'Error' })).details, expected);
    });
  });
});
