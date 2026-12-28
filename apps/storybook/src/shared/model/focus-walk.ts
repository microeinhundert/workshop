import { Array, Option, Result } from 'effect';

/**
 * Where something stands in the window, in CSS pixels.
 */
interface Place {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * Something the focus stopped at on its way through a story.
 */
export interface FocusStop {
  /**
   * How many pixels the focus changed so much that the change can be told, a contrast of 3 : 1.
   */
  readonly changedPixels: number;
  /**
   * Whether it stands behind the stop before it in the document, which is the order it is read out in.
   */
  readonly isBehindLast: boolean;
  readonly name: string;
  readonly place: Place;
}

/**
 * The way of the focus through a story, from before its first stop on.
 */
export interface FocusWalk {
  /**
   * Whether it came out behind the last stop.
   */
  readonly hasLeft: boolean;
  /**
   * What can be worked and was no stop.
   */
  readonly missed: readonly string[];
  readonly stops: readonly FocusStop[];
}

/**
 * The fewest pixels the focus has to change: a line of two pixels under the smallest target there may be.
 */
const LEAST_CHANGED_PIXELS = 48;

/**
 * Whether two places have a row of the window in common.
 */
const isInRowOf = (place: Place, other: Place): boolean => {
  return place.top < other.bottom && place.bottom > other.top;
};

/**
 * Whether something is read before another in the window: it stands left of it in the same row, or ends above it. What
 * stands in a column of its own further right may begin higher.
 */
const isReadBefore = (place: Place, other: Place): boolean => {
  if (isInRowOf(place, other)) {
    return place.right <= other.left;
  }

  return place.bottom <= other.top && place.left < other.right;
};

/**
 * What is wrong between a stop and the one before it.
 */
const orderFault = (last: FocusStop, stop: FocusStop): Option.Option<string> => {
  if (!stop.isBehindLast) {
    return Option.some(`"${stop.name}" has the focus after "${last.name}" and is read out before it`);
  }

  if (isReadBefore(stop.place, last.place)) {
    return Option.some(`"${stop.name}" has the focus after "${last.name}" and stands before it in the window`);
  }

  return Option.none();
};

/**
 * The stops that do not show that they have the focus.
 */
export const hiddenStops = ({ stops }: Pick<FocusWalk, 'stops'>): readonly string[] => {
  return Array.filterMap(stops, ({ changedPixels, name }) => {
    if (changedPixels >= LEAST_CHANGED_PIXELS) {
      return Result.failVoid;
    }

    return Result.succeed(`"${name}" does not show that it has the focus (${changedPixels} pixels change)`);
  });
};

/**
 * What is wrong with the way of the focus through a story.
 */
export const focusFaults = ({ hasLeft, missed, stops }: FocusWalk): readonly string[] => {
  return [
    ...(hasLeft ? [] : ['the focus never leaves the story']),
    ...Array.map(missed, (name) => {
      return `"${name}" is never reached`;
    }),
    ...Array.getSomes(Array.zipWith(stops, Array.drop(stops, 1), orderFault)),
    ...hiddenStops({
      stops,
    }),
  ];
};
