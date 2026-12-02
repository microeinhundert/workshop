import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Option } from 'effect';

import { leavingTo, lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The first snapshot of the gallery.
 */
const ADA = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * Two snapshots of the gallery.
 */
const GALLERY = [ADA, commonsSnapshotTakenOn(2, '2025-01-02')];

/**
 * The place of the lightbox open at the snapshot of an id.
 */
const openAt = (id: string) => {
  return lightboxPlace({
    address: Option.some(SnapshotIdSchema.make(id)),
    hasMoreToLoad: false,
    remembered: Option.none(),
    snapshots: GALLERY,
  });
};

describe('Snapshot lightbox place', () => {
  it('is open at the snapshot the address names, with the gallery’s neighbours of it', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:1')),
      hasMoreToLoad: false,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id, Option.isSome(place.shown), Option.isSome(place.next), Option.isNone(place.previous)], [true, Option.some('commons:1'), true, true, true]);
  });

  it('stays on the snapshot it showed, closed, while its close plays out', () => {
    const place = lightboxPlace({
      address: Option.none(),
      hasMoreToLoad: false,
      remembered: Option.some(SnapshotIdSchema.make('commons:2')),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id, Option.isSome(place.shown)], [false, Option.some('commons:2'), true]);
  });

  it('is open on a linked snapshot the gallery does not hold, without neighbours', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:99')),
      hasMoreToLoad: false,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, Option.isNone(place.shown), Option.isNone(place.next), Option.isNone(place.previous)], [true, true, true, true]);
  });

  it('has a next snapshot to load at the last one of a gallery with a next page', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:2')),
      hasMoreToLoad: true,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.loadsNext, openAt('commons:2').loadsNext, openAt('commons:1').loadsNext], [true, false, false]);
  });

  it('has no next snapshot to load for a snapshot the gallery does not hold', () => {
    const place = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:99')),
      hasMoreToLoad: true,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.isFalse(place.loadsNext);
  });

  it('reads its position among the gallery’s snapshots, still growing while a next page loads', () => {
    const loading = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:2')),
      hasMoreToLoad: true,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([openAt('commons:1').position, loading.position], [Option.some('1 of 2'), Option.some('2 of 2+')]);
  });

  it('shows nothing, closed, once its close has played out', () => {
    const place = lightboxPlace({
      address: Option.none(),
      hasMoreToLoad: false,
      remembered: Option.none(),
      snapshots: GALLERY,
    });

    assert.deepStrictEqual([place.isOpen, place.id], [false, Option.none()]);
  });

  it('goes on to the next snapshot', () => {
    assert.deepStrictEqual(leavingTo(openAt('commons:1'), SnapshotIdSchema.make('commons:1')), Option.some(Option.some('commons:2')));
  });

  it('goes back to the previous snapshot when it was the last', () => {
    assert.deepStrictEqual(leavingTo(openAt('commons:2'), SnapshotIdSchema.make('commons:2')), Option.some(Option.some('commons:1')));
  });

  it('stays where it is while the rejected snapshot is not the one it shows', () => {
    assert.deepStrictEqual(leavingTo(openAt('commons:1'), SnapshotIdSchema.make('commons:2')), Option.none());
  });

  it('closes when the rejected snapshot was the only one', () => {
    const only = lightboxPlace({
      address: Option.some(SnapshotIdSchema.make('commons:1')),
      hasMoreToLoad: false,
      remembered: Option.none(),
      snapshots: [ADA],
    });

    assert.deepStrictEqual(leavingTo(only, SnapshotIdSchema.make('commons:1')), Option.some(Option.none()));
  });
});
