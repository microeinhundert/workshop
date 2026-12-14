import { assert, describe, it } from '@effect/vitest';
import { Array, Schema } from 'effect';

import { GenerationStatusSchema, isGenerationFailed, isGenerationPending } from '#src/features/generations/model/generation-status.ts';
import { predecessorsOf, statusesBefore } from '#src/features/generations/model/generation-transitions.ts';
import { GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { ProviderStatusSchema } from '#src/features/generations/model/provider-outcome.ts';
import { CREATED, emptyGroup, generation } from '#tests/helpers/generation-records.ts';

/**
 * A status of a generation that ended without an image.
 */
const FailedStatusSchema = GenerationStatusSchema.check(Schema.makeFilter(isGenerationFailed));

/**
 * A status the provider reports while a job is still running.
 */
const RunningStatusSchema = ProviderStatusSchema.check(Schema.makeFilter(isGenerationPending));

/**
 * Whether a save of a generation with the next status may replace a stored one with the given status.
 */
const mayFollow = (stored: typeof GenerationStatusSchema.Type, next: typeof GenerationStatusSchema.Type) => {
  return Array.contains(statusesBefore(next), stored);
};

describe('Generation transitions', () => {
  it.prop(
    'lets a finished generation only be deleted',
    {
      next: GenerationStatusSchema,
    },
    ({ next }) => {
      return mayFollow('Ready', next) === (next === 'Deleted');
    },
  );

  it.prop(
    'lets a generation that ended without an image only be deleted or take the result a download in flight brought',
    {
      next: GenerationStatusSchema,
      stored: FailedStatusSchema,
    },
    ({ next, stored }) => {
      return mayFollow(stored, next) === Array.contains(['Deleted', 'Ready'], next);
    },
  );

  it.prop(
    'lets a generation of unknown outcome only be deleted',
    {
      next: GenerationStatusSchema,
    },
    ({ next }) => {
      return mayFollow('Unknown', next) === (next === 'Deleted');
    },
  );

  it.prop(
    'lets nothing follow a deletion',
    {
      next: GenerationStatusSchema,
    },
    ({ next }) => {
      return !mayFollow('Deleted', next);
    },
  );

  it.prop(
    'lets every status but a deletion be deleted',
    {
      stored: GenerationStatusSchema,
    },
    ({ stored }) => {
      return mayFollow(stored, 'Deleted') === (stored !== 'Deleted');
    },
  );

  it.prop(
    'lets a running job take every status the provider reports',
    {
      next: ProviderStatusSchema,
      stored: RunningStatusSchema,
    },
    ({ next, stored }) => {
      return mayFollow(stored, next);
    },
  );

  it('lets a submission be accepted, be rejected, lose its outcome or be deleted', () => {
    const next = Array.filter(GenerationStatusSchema.literals, (status) => {
      return mayFollow('Submitting', status);
    });

    assert.sameMembers(next, ['Pending', 'Rejected', 'Unknown', 'Deleted']);
  });

  it('lets a running job whose result expired be rejected', () => {
    assert.isTrue(mayFollow('Generating', 'Rejected'));
  });

  it('answers the statuses a generation may be saved over', () => {
    assert.deepStrictEqual(predecessorsOf(generation('Unknown')), ['Submitting']);
  });

  it('lets a group be saved over every status but a deletion, as a tombstone too', () => {
    const live = Array.filter(GroupStatusSchema.literals, (status) => {
      return status !== 'Deleted';
    });

    assert.deepStrictEqual(predecessorsOf(emptyGroup()), live);
    assert.deepStrictEqual(predecessorsOf(emptyGroup().delete(CREATED)), live);
  });
});
