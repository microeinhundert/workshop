import { Array, pipe } from 'effect';

/**
 * The line a name is laid out on, and how wide that line is once it holds the name.
 */
interface LineFill {
  readonly index: number;
  readonly width: number;
}

/**
 * A name with the line it is laid out on.
 */
interface PlacedName {
  readonly index: number;
  readonly name: string;
}

/**
 * The fill before the first name: an empty first line.
 */
const START_LINE: LineFill = {
  index: 0,
  width: 0,
};

/**
 * Whether two names are on the same line.
 */
const isSameLine = (self: PlacedName, that: PlacedName): boolean => {
  return self.index === that.index;
};

/**
 * The fill after a name that joins the line it is placed on.
 */
const joined = (fill: LineFill, name: string): LineFill => {
  if (fill.width === 0) {
    return {
      index: fill.index,
      width: name.length,
    };
  }

  return {
    index: fill.index,
    width: fill.width + 1 + name.length,
  };
};

/**
 * The fill after one more name, with the name placed: it joins the line when the
 * line is empty or the name fits within `width`, and opens the next line otherwise.
 */
const place = (width: number) => {
  return (fill: LineFill, name: string): readonly [LineFill, readonly PlacedName[]] => {
    const next: LineFill =
      fill.width === 0 || fill.width + 1 + name.length <= width
        ? joined(fill, name)
        : {
            index: fill.index + 1,
            width: name.length,
          };

    return [
      next,
      [
        {
          index: next.index,
          name,
        },
      ],
    ];
  };
};

/**
 * The names of a list laid out in lines, each line as wide as `width` allows, the names of a line separated by a space.
 */
export const laidOutNames = (names: readonly string[], width: number): readonly string[] => {
  const [, placed] = Array.mapAccum(names, START_LINE, place(width));

  return pipe(
    Array.flatten(placed),
    Array.match({
      onEmpty: Array.empty<Array.NonEmptyArray<PlacedName>>,
      onNonEmpty: Array.groupWith(isSameLine),
    }),
    Array.map((group) => {
      return Array.join(
        Array.map(group, ({ name }) => {
          return name;
        }),
        ' ',
      );
    }),
  );
};
