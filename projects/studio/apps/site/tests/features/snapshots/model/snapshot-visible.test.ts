import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, DateTime, Option } from 'effect';

import { favoriteOf, withoutRejected } from '#src/features/snapshots/model/snapshot-visible.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * Two snapshots of the gallery.
 */
const ADA = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * The second snapshot of the gallery.
 */
const BEN = commonsSnapshotTakenOn(2, '2025-01-02');

/**
 * Both snapshots of the gallery.
 */
const GALLERY = [ADA, BEN];

describe('Visible snapshots', () => {
  it('leave out the rejected ones and keep the order of the others', () => {
    assert.deepStrictEqual(
      Array.map(withoutRejected(GALLERY, [SnapshotIdSchema.make('commons:1')]), (snapshot) => {
        return snapshot.id;
      }),
      ['commons:2'],
    );
  });

  it('find the favorite saved under an id', () => {
    const saved = {
      licenceCheckedAt: DateTime.makeUnsafe(0),
      notes: '',
      savedAt: DateTime.makeUnsafe(0),
      snapshot: BEN,
    };

    assert.deepStrictEqual([Option.isSome(favoriteOf([saved], saved.snapshot.id)), Option.isNone(favoriteOf([], saved.snapshot.id))], [true, true]);
  });
});
