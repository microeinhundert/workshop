import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search';
import { DateTime, Option, Result } from 'effect';

import { requireKeptRejection } from '#src/features/snapshots/model/snapshot-rejection-rule.ts';

/**
 * The press of a choice on a snapshot.
 */
const pressed = (isRejected: boolean) => {
  return {
    chosenAt: DateTime.makeUnsafe('2026-01-02T00:00:00.000Z'),
    id: SnapshotIdSchema.make('commons:42'),
    isRejected,
  };
};

describe('The rejection a save kept', () => {
  it('is the state the save answered', () => {
    assert.deepStrictEqual([requireKeptRejection(Option.some(true), pressed(false)), requireKeptRejection(Option.some(false), pressed(true))], [Result.succeed(true), Result.succeed(false)]);
  });

  it('is not rejected for an undo that kept no row', () => {
    assert.deepStrictEqual(requireKeptRejection(Option.none(), pressed(false)), Result.succeed(false));
  });

  it('fails as a validation failure for a rejection that kept no row', () => {
    const kept = requireKeptRejection(Option.none(), pressed(true)).pipe(
      Result.mapError((failure) => {
        return failure._tag;
      }),
    );

    assert.deepStrictEqual(kept, Result.fail('ValidationError'));
  });
});
