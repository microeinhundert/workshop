import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, Option } from 'effect';

/**
 * The snapshot the lightbox shows among the gallery's, and the ones beside it: each is none when the gallery has no
 * such snapshot (the lightbox was opened by a link to a snapshot the gallery does not hold, or sits at an end).
 */
export interface SnapshotNeighbours {
  readonly next: Option.Option<Snapshot>;
  readonly previous: Option.Option<Snapshot>;
  readonly shown: Option.Option<Snapshot>;
}

/**
 * The snapshot of an id among the gallery's snapshots, with the one before it and the one after it.
 */
export const neighboursOf = (snapshots: readonly Snapshot[], id: SnapshotId): SnapshotNeighbours => {
  const position = Array.findFirstIndex(snapshots, (snapshot) => {
    return snapshot.id === id;
  });

  return {
    next: Option.flatMap(position, (index) => {
      return Array.get(snapshots, index + 1);
    }),
    previous: Option.flatMap(position, (index) => {
      return Array.get(snapshots, index - 1);
    }),
    shown: Option.flatMap(position, (index) => {
      return Array.get(snapshots, index);
    }),
  };
};

/**
 * Where the snapshot of an id sits among the gallery's, as the lightbox's counter reads it: "2 of 24", or "2 of 24+"
 * while the gallery has a next page to load, since its total is not known yet. None for a snapshot the gallery does not
 * hold.
 */
export const positionOf = (snapshots: readonly Snapshot[], id: SnapshotId, hasMoreToLoad: boolean): Option.Option<string> => {
  return Option.map(
    Array.findFirstIndex(snapshots, (snapshot) => {
      return snapshot.id === id;
    }),
    (index) => {
      return `${index + 1} of ${snapshots.length}${hasMoreToLoad ? '+' : ''}`;
    },
  );
};
