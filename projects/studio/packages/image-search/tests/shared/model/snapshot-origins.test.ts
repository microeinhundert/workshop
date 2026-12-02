import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { dedupeSnapshots, originKeyOf, originOf, originsOf, withOriginsOf } from '#src/shared/model/snapshot-origins.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { openverseSnapshotWith, snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * The Openverse record of the Commons file with a page id, which lists the file's Commons page as another origin.
 */
const openverseListingOf = (number: number, pageId: number) => {
  return openverseSnapshotWith(number, {
    alsoFrom: [originOf(snapshotWith(pageId))],
  });
};

/**
 * The ids of snapshots.
 */
const idsOf = (snapshots: readonly Snapshot[]) => {
  return Array.map(snapshots, (snapshot) => {
    return snapshot.id;
  });
};

describe('Snapshot origins', () => {
  it('names a snapshot with no other origin by its own id', () => {
    assert.strictEqual(originKeyOf(openverseSnapshotWith(1)), openverseSnapshotWith(1).id);
  });

  it('names the same origin by the Commons id, whichever provider lists the file', () => {
    assert.strictEqual(originKeyOf(openverseListingOf(1, 77)), originKeyOf(snapshotWith(77)));
  });

  it('lists the own origin of a snapshot first, then the others', () => {
    assert.deepStrictEqual(originsOf(openverseListingOf(1, 77)), [originOf(openverseSnapshotWith(1)), originOf(snapshotWith(77))]);
  });

  it('adds the origins of another listing once, and never lists a snapshot as its own origin', () => {
    const merged = withOriginsOf(snapshotWith(77), openverseListingOf(1, 77));

    assert.deepStrictEqual(merged.alsoFrom, [originOf(openverseSnapshotWith(1))]);
  });

  it('shows one photograph once when two providers list it, leading with Commons and keeping both origins', () => {
    const unique = dedupeSnapshots([openverseListingOf(1, 77), snapshotWith(77)]);

    assert.deepStrictEqual(idsOf(unique), [snapshotWith(77).id]);
    assert.deepStrictEqual(unique[0]?.alsoFrom, [originOf(openverseSnapshotWith(1))]);
  });

  it('leads with Commons whichever order the providers answer in', () => {
    const unique = dedupeSnapshots([snapshotWith(77), openverseListingOf(1, 77)]);

    assert.deepStrictEqual(idsOf(unique), [snapshotWith(77).id]);
    assert.deepStrictEqual(unique[0]?.alsoFrom, [originOf(openverseSnapshotWith(1))]);
  });

  it('keeps photographs of different origins apart, in the order they first appear', () => {
    const unique = dedupeSnapshots([openverseSnapshotWith(2), snapshotWith(77), openverseSnapshotWith(3), snapshotWith(77)]);

    assert.deepStrictEqual(idsOf(unique), [openverseSnapshotWith(2).id, snapshotWith(77).id, openverseSnapshotWith(3).id]);
  });
});
