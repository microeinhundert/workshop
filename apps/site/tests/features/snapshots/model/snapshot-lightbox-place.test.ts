import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Option } from 'effect';

import { lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * Two snapshots of the gallery.
 */
const GALLERY = [commonsSnapshotTakenOn(1, '2025-01-01'), commonsSnapshotTakenOn(2, '2025-01-02')];

describe('Snapshot lightbox place', () => {
  it('is open at the snapshot the address names, with the gallery’s neighbours of it', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:1')),
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id, Option.isSome(place.shown), Option.isSome(place.next), Option.isNone(place.previous)], [true, Option.some('commons:1'), true, true, true]);
  });

  it('stays on the snapshot it showed, closed, while its close plays out', () => {
    const place = lightboxPlace({
      address: Option.none(),
      remembered: Option.some(SnapshotIdSchema.make('commons:2')),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id, Option.isSome(place.shown)], [false, Option.some('commons:2'), true]);
  });

  it('is open on a linked snapshot the gallery does not hold, without neighbours', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:99')),
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, Option.isNone(place.shown), Option.isNone(place.next), Option.isNone(place.previous)], [true, true, true, true]);
  });

  it('shows nothing, closed, once its close has played out', () => {
    const place = lightboxPlace({
      address: Option.none(),
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id], [false, Option.none()]);
  });
});
