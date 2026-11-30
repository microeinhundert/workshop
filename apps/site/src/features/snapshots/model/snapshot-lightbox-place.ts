import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Function, Option } from 'effect';

import { neighboursOf, type SnapshotNeighbours } from '#src/features/snapshots/model/snapshot-neighbours.ts';

/**
 * What the page knows of the lightbox: the snapshot its address names (`?snapshot=`), the one it remembers showing last,
 * which stays on screen while the lightbox closes, and the snapshots the gallery holds.
 */
export interface LightboxMemory {
  readonly address: Option.Option<SnapshotId>;
  readonly remembered: Option.Option<SnapshotId>;
  readonly snapshots: readonly Snapshot[];
}

/**
 * Where the lightbox is: whether it is open (the address names a snapshot), the snapshot it shows, the gallery's own
 * record of it and of its neighbours.
 */
export interface LightboxPlace extends SnapshotNeighbours {
  readonly id: Option.Option<SnapshotId>;
  readonly isOpen: boolean;
}

/**
 * The neighbours of a lightbox that shows nothing.
 */
const NO_NEIGHBOURS: SnapshotNeighbours = {
  next: Option.none(),
  previous: Option.none(),
  shown: Option.none(),
};

/**
 * Where the lightbox is: open while the address names a snapshot, which it shows, else the one it showed last until its
 * close has played out. The neighbours are those of the snapshot the gallery holds, none for one it does not.
 */
export const lightboxPlace = (memory: LightboxMemory): LightboxPlace => {
  const id = Option.orElse(memory.address, () => {
    return memory.remembered;
  });

  const neighbours = Option.match(id, {
    onNone: Function.constant(NO_NEIGHBOURS),
    onSome: (shown) => {
      return neighboursOf(memory.snapshots, shown);
    },
  });

  return {
    ...neighbours,
    id,
    isOpen: Option.isSome(memory.address),
  };
};
