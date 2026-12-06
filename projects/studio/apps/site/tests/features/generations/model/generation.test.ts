import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { DateTime, Option, Result } from 'effect';

import { Generation } from '#src/features/generations/model/generation.ts';
import { ProviderObservationSchema } from '#src/features/generations/model/provider-outcome.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { draft } from '#tests/helpers/complete-draft.ts';

/**
 * Generation submitted from the complete draft.
 */
const generation = () => {
  const { snapshot } = Result.getOrThrow(draft().requireGenerationInput());

  return Generation.make({
    created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
    draftId: DraftIdSchema.make('draft'),
    input: snapshot,
    requestId: RequestIdSchema.make('request'),
    resolution: '2k',
    status: 'Pending',
  });
};

describe('Generation observations', () => {
  it('leaves the original generation unchanged when the provider answers', () => {
    const original = generation();

    const observed = original.observe(
      ProviderObservationSchema.make({
        progress: Option.some(0.5),
        status: 'Ready',
      }),
    );

    assert.strictEqual(original.status, 'Pending');
    assert.strictEqual(observed.status, 'Ready');
  });

  it.each<{
    readonly status: 'Content Moderated' | 'Request Moderated';
  }>([
    {
      status: 'Request Moderated',
    },
    {
      status: 'Content Moderated',
    },
  ])('keeps the moderation reasons of a job BFL reports as $status', ({ status }) => {
    const observed = generation().observe(
      ProviderObservationSchema.make({
        details: Option.some({
          'Moderation Reasons': ['Violence', 'Sexual Content'],
        }),
        status,
      }),
    );

    assertSome(observed.error, 'BFL moderation flagged: Violence, Sexual Content');
  });

  it('keeps the moderation reasons when BFL’s error detail is not text', () => {
    const observed = generation().observe(
      ProviderObservationSchema.make({
        details: Option.some({
          error: {
            code: 7,
          },
          'Moderation Reasons': ['Self Harm'],
        }),
        status: 'Content Moderated',
      }),
    );

    assertSome(observed.error, 'BFL moderation flagged: Self Harm');
  });

  it('keeps no error for a moderated job BFL names no moderation reason for', () => {
    const observed = generation().observe(
      ProviderObservationSchema.make({
        details: Option.some({
          'Moderation Reasons': [],
        }),
        status: 'Content Moderated',
      }),
    );

    assertNone(observed.error);
  });
});
