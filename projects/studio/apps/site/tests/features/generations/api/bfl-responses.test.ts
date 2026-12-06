import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Effect, Schema, Tuple } from 'effect';

import { BflObservationSchema } from '#src/features/generations/api/bfl-responses.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';

/**
 * Decodes a `get_result` answer through the adapter's response schema.
 */
const decodeObservation = Schema.decodeUnknownEffect(BflObservationSchema);

describe('BFL status answer', () => {
  it.effect.each(
    Tuple.make(
      {
        answer: {
          details: null,
          id: 'bfl-test',
          preview: null,
          progress: null,
          result: null,
          status: 'Pending',
        },
        case: 'as null',
      },
      {
        answer: {
          status: 'Pending',
        },
        case: 'left out',
      },
    ),
  )('reads result, progress and details reported $case as none', ({ answer }) => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation(answer);

      assert.deepStrictEqual(
        observation,
        ProviderObservationSchema.make({
          status: 'Pending',
        }),
      );
    });
  });

  it.effect('reads the delivered sample of a finished job', () => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation({
        details: null,
        preview: null,
        progress: null,
        result: {
          sample: 'https://delivery.bfl.ai/result.png',
        },
        status: 'Ready',
      });

      assertSome(observation.result, {
        sample: 'https://delivery.bfl.ai/result.png',
      });
    });
  });

  it.effect.each(
    Tuple.make(
      {
        case: 'a null error',
        details: {
          error: null,
        },
      },
      {
        case: 'no error',
        details: {},
      },
      {
        case: 'an error',
        details: {
          error: 'Provider task failed',
        },
      },
      {
        case: 'moderation reasons',
        details: {
          'Moderation Reasons': ['Violence', 'Self Harm'],
        },
      },
    ),
  )('reads failure details with $case unchanged', ({ details }) => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation({
        details,
        status: 'Error',
      });

      assertSome(observation.details, details);
    });
  });

  it.effect('reads a moderated job whose moderation reasons are not a list of text', () => {
    return Effect.gen(function* () {
      const observation = yield* decodeObservation({
        details: {
          'Moderation Reasons': null,
        },
        status: 'Content Moderated',
      });

      assert.strictEqual(observation.status, 'Content Moderated');
    });
  });
});
