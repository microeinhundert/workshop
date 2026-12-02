import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { DateTime, Option } from 'effect';

import { toggledFavorite } from '#src/features/snapshots/model/snapshot-favorite-choice.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A snapshot the page shows.
 */
const SHOWN = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * The same snapshot, saved.
 */
const SAVED = {
  licenceCheckedAt: DateTime.makeUnsafe(0),
  notes: '',
  savedAt: DateTime.makeUnsafe(0),
  snapshot: SHOWN,
};

describe('Toggled favorite', () => {
  it('chooses a favorite with the record of a snapshot that is none', () => {
    assert.deepStrictEqual(
      toggledFavorite(SHOWN.id, {
        favorites: [],
        snapshots: [SHOWN],
      }),
      Option.some({
        id: SHOWN.id,
        snapshot: SHOWN,
      }),
    );
  });

  it('chooses no favorite for a snapshot that is one, even when the page no longer shows it', () => {
    assert.deepStrictEqual(
      toggledFavorite(SHOWN.id, {
        favorites: [SAVED],
        snapshots: [],
      }),
      Option.some({
        id: SHOWN.id,
      }),
    );
  });

  it('chooses nothing for a snapshot the page does not show and no one saved', () => {
    assert.deepStrictEqual(
      toggledFavorite(SnapshotIdSchema.make('commons:9'), {
        favorites: [],
        snapshots: [SHOWN],
      }),
      Option.none(),
    );
  });
});
