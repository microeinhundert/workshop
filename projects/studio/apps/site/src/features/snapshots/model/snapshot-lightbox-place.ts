import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Function, Option, pipe, Struct } from 'effect';

import { neighboursOf, positionOf, type SnapshotNeighbours } from '#src/features/snapshots/model/snapshot-neighbours.ts';

/**
 * What the page knows of the lightbox: the snapshot its address names (`?snapshot=`), the one it remembers showing last,
 * which stays on screen while the lightbox closes, the snapshots the gallery holds and whether the gallery has a next
 * page to load.
 */
export interface LightboxMemory {
  readonly address: Option.Option<SnapshotId>;
  readonly hasMoreToLoad: boolean;
  readonly remembered: Option.Option<SnapshotId>;
  readonly snapshots: readonly Snapshot[];
}

/**
 * Where the lightbox is: whether it is open (the address names a snapshot), the snapshot it shows, the gallery's own
 * record of it and of its neighbours, and its position among the gallery's snapshots as its counter reads it, none
 * for a snapshot the gallery does not hold.
 */
export interface LightboxPlace extends SnapshotNeighbours {
  readonly id: Option.Option<SnapshotId>;
  readonly isOpen: boolean;
  /**
   * Whether the snapshot after the last one the gallery holds is yet to load: the lightbox shows the last snapshot
   * and the gallery has a next page.
   */
  readonly loadsNext: boolean;
  readonly position: Option.Option<string>;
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
 * close has played out. The neighbours are those of the snapshot the gallery holds, none for one it does not; the
 * snapshot after the last one is yet to load while the gallery has a next page.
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
    loadsNext: memory.hasMoreToLoad && Option.isSome(neighbours.shown) && Option.isNone(neighbours.next),
    position: Option.flatMap(id, (shown) => {
      return positionOf(memory.snapshots, shown, memory.hasMoreToLoad);
    }),
  };
};

/**
 * Where the lightbox goes when the snapshot it shows leaves the gallery (it was rejected): none while it shows another
 * or is closed, else the next snapshot, the previous one when it was the last, or none when it was the only one, which
 * closes it.
 */
export const leavingTo = (place: LightboxPlace, id: SnapshotId): Option.Option<Option.Option<SnapshotId>> => {
  if (!place.isOpen || !Option.contains(place.id, id)) {
    return Option.none();
  }

  return pipe(
    place.next,
    Option.orElse(() => {
      return place.previous;
    }),
    Option.map(Struct.get('id')),
    Option.some,
  );
};

/**
 * Where the lightbox goes once the gallery's pages changed, while it waits for the next page after the snapshot it was
 * moved on from (`loadingAfter`): none while the page is still on its way, else the move: none when the lightbox left
 * that snapshot or the page came without a snapshot after it, the snapshot after it otherwise.
 */
export const awaitedNext = (place: LightboxPlace, isLoading: boolean) => {
  return (loadingAfter: SnapshotId): Option.Option<Option.Option<Snapshot>> => {
    if (!place.isOpen || !Option.contains(place.id, loadingAfter)) {
      return Option.some(Option.none());
    }

    if (Option.isNone(place.next) && isLoading) {
      return Option.none();
    }

    return Option.some(place.next);
  };
};

/**
 * The snapshot the lightbox shows once a rejection moved it: the one it moved to, or none when it closed, else the one
 * it showed.
 */
export const shownAfterReject = (shown: Option.Option<SnapshotId>, moved: Option.Option<Option.Option<SnapshotId>>) => {
  return Option.match(moved, {
    onNone: Function.constant(shown),
    onSome: Function.identity,
  });
};
