import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Option } from 'effect';

import { neighboursOf, positionOf } from '#src/features/snapshots/model/snapshot-neighbours.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * Three snapshots of the gallery, in order.
 */
const GALLERY = [commonsSnapshotTakenOn(1, '2025-01-01'), commonsSnapshotTakenOn(2, '2025-01-02'), commonsSnapshotTakenOn(3, '2025-01-03')];

/**
 * The ids of the snapshots among a snapshot's neighbours, as `[previous, shown, next]`.
 */
const idsAround = (id: string) => {
  const { next, previous, shown } = neighboursOf(GALLERY, SnapshotIdSchema.make(id));

  return Array.map([previous, shown, next], (snapshot) => {
    return Option.map(snapshot, (found) => {
      return found.id;
    });
  });
};

describe('Snapshot neighbours', () => {
  it('finds the snapshot before and after one in the middle', () => {
    assert.deepStrictEqual(idsAround('commons:2'), [Option.some('commons:1'), Option.some('commons:2'), Option.some('commons:3')]);
  });

  it('has no previous snapshot at the start', () => {
    assert.deepStrictEqual(idsAround('commons:1'), [Option.none(), Option.some('commons:1'), Option.some('commons:2')]);
  });

  it('has no next snapshot at the end', () => {
    assert.deepStrictEqual(idsAround('commons:3'), [Option.some('commons:2'), Option.some('commons:3'), Option.none()]);
  });

  it('finds no neighbours for a snapshot the gallery does not hold', () => {
    assert.deepStrictEqual(idsAround('commons:9'), [Option.none(), Option.none(), Option.none()]);
  });

  it('reads the position of a snapshot among the gallery’s', () => {
    assert.deepStrictEqual(positionOf(GALLERY, SnapshotIdSchema.make('commons:2'), false), Option.some('2 of 3'));
  });

  it('marks the total as still growing while the gallery has a next page', () => {
    assert.deepStrictEqual(positionOf(GALLERY, SnapshotIdSchema.make('commons:3'), true), Option.some('3 of 3+'));
  });

  it('has no position for a snapshot the gallery does not hold', () => {
    assert.deepStrictEqual(positionOf(GALLERY, SnapshotIdSchema.make('commons:9'), false), Option.none());
  });
});
