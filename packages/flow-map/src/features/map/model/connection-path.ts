import { Match, Option } from 'effect';

import type { ConnectionKind } from '#src/features/map/model/drawn-connections.ts';
import type { Box } from '#src/features/map/model/stacked.ts';

/**
 * The tip of the arrow at the end of a line: its shape on a square, and the point of it that stands on the line's end.
 */
export const TIP = {
  path: 'M1 0.8L7 4L1 7.2Z',
  pointX: 6,
  pointY: 4,
  size: 8,
};

/**
 * Leaves room for the tip of the arrow.
 */
const TIP_GAP = 1;

/**
 * Where all blocks stand below each other, the lines run along their left side.
 */
const INSET = 22;

/**
 * Two blocks this near to one height are joined by a straight line.
 */
const LEVEL_TOLERANCE = 3;

/**
 * The two blocks that a line joins.
 */
interface Ends {
  readonly from: Box;
  readonly to: Box;
}

/**
 * How high the middle of a block is.
 */
const middleOf = ({ bottom, top }: Box) => {
  return (top + bottom) / 2;
};

/**
 * How far to the right the middle of a block is.
 */
const centreOf = ({ left, right }: Box) => {
  return (left + right) / 2;
};

/**
 * Straight down to a block that stands below, or up to one that stands above.
 */
const upright = (across: number, { from, to }: Ends) => {
  if (to.top < from.top) {
    return `M${across} ${from.top}V${to.bottom + TIP_GAP}`;
  }

  return `M${across} ${from.bottom}V${to.top - TIP_GAP}`;
};

/**
 * Whether the two stand one above the other.
 */
const areStacked = ({ from, to }: Ends) => {
  return to.left < from.right && from.left < to.right;
};

/**
 * From the side of a block to one in another column, with its bend between the columns, where no block stands.
 */
const sideways = ({ from, to }: Ends) => {
  const isToTheRight = to.left > from.left;
  const edge = isToTheRight ? from.right : from.left;
  const tip = isToTheRight ? to.left - TIP_GAP : to.right + TIP_GAP;
  const bend = isToTheRight ? (from.right + to.left) / 2 : (from.left + to.right) / 2;
  const start = `M${edge} ${middleOf(from)}`;

  if (Math.abs(middleOf(from) - middleOf(to)) < LEVEL_TOLERANCE) {
    return `${start}H${tip}`;
  }

  return `${start}H${bend}V${middleOf(to)}H${tip}`;
};

/**
 * From one block to another, where the columns stand side by side.
 */
const betweenColumns = (ends: Ends) => {
  if (areStacked(ends)) {
    return upright(centreOf(ends.from), ends);
  }

  return sideways(ends);
};

/**
 * From a block to what hangs on it: beside the block, or below it and set in.
 */
const toAttachment = (ends: Ends) => {
  const { from, to } = ends;

  if (areStacked(ends)) {
    return `M${from.left + INSET} ${from.bottom}V${middleOf(to)}H${to.left - TIP_GAP}`;
  }

  return sideways(ends);
};

/**
 * From one block of the line to a later one.
 */
const alongTheLine = (ends: Ends, isWide: boolean) => {
  if (isWide) {
    return betweenColumns(ends);
  }

  return upright(ends.from.left + INSET, ends);
};

/**
 * The line that joins two blocks, as an SVG path. In one column a block beside
 * the line has none, since it would run through others: its block says it in words.
 */
export const connectionPath = (kind: ConnectionKind, ends: Ends, isWide: boolean): Option.Option<string> => {
  return Match.value(kind).pipe(
    Match.when('along', () => {
      return Option.some(alongTheLine(ends, isWide));
    }),
    Match.when('aside', () => {
      if (!isWide) {
        return Option.none();
      }

      return Option.some(betweenColumns(ends));
    }),
    Match.when('attachment', () => {
      return Option.some(toAttachment(ends));
    }),
    Match.exhaustive,
  );
};
