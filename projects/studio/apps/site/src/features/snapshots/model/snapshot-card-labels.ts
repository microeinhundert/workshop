import { Option } from 'effect';

import type { SnapshotCardTile } from '#src/features/snapshots/model/snapshot-card.ts';

/**
 * The eyebrow of the snapshot card's header: what the card holds.
 */
export const snapshotCardEyebrow = (count: number) => {
  if (count === 1) {
    return 'Snapshot';
  }

  return `${count} snapshots`;
};

/**
 * The name of a tile, its title once known and its snapshot ID otherwise, which names its picture and its region.
 */
export const tileName = (tile: SnapshotCardTile) => {
  return Option.getOrElse(Option.fromUndefinedOr(tile.title), () => {
    return tile.id;
  });
};

/**
 * What stands where a tile's picture would be when the card carries none.
 */
export const MISSING_PICTURE_NOTE = 'No preview';
