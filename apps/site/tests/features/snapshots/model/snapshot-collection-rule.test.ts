import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Option, pipe, Result, String } from 'effect';

import { requireCollectionName, requireSnapshotCollection } from '#src/features/snapshots/model/snapshot-collection-rule.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * What the failure of a name that is none says.
 */
const NAME_RULE = 'Name the collection in 1 to 80 characters';

/**
 * The message of the failure of a name, as it fails.
 */
const requireMessageOf = (text: string) => {
  return Result.mapError(requireCollectionName(text), (failure) => {
    return failure.message;
  });
};

describe('Snapshot collection rules', () => {
  it('keep a name without the space around it', () => {
    assertSuccess(requireCollectionName('  Summer streets '), 'Summer streets');
  });

  it('refuse a name that is empty or only space, and one that is too long', () => {
    assertFailure(requireMessageOf('   '), NAME_RULE);
    assertFailure(requireMessageOf(pipe('x', String.repeat(81))), NAME_RULE);
  });

  it('answer the value of a collection that exists', () => {
    assertSuccess(requireSnapshotCollection(Option.some('Summer streets')), 'Summer streets');
  });

  it('fail not found for a collection that is none', () => {
    assertFailure(
      requireSnapshotCollection(Option.none()),
      NotFoundError.make({
        message: 'That collection does not exist',
      }),
    );
  });
});
