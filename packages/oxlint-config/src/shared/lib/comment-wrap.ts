import { Array, Function, Number, Option, pipe, Predicate, String, Tuple } from 'effect';

import { type CommentLine, fillWords, type KindedLine, type LineKind, markerOf, type Unit, unitsOf, wordsOf } from './comment-units.ts';

/**
 * The width a comment line stays within, frame included: the width the prose of
 * the repository is wrapped at, which the formatter does not enforce for comments.
 */
export const COMMENT_WIDTH = 120;

/**
 * Where the filling of a paragraph goes on: the words not placed yet, and what stands before the next line's words.
 */
interface Filling {
  /**
   * What the next line opens with.
   */
  readonly opening: string;
  /**
   * The words not placed on a line yet.
   */
  readonly words: readonly string[];
}

/**
 * The kinds of a unit that is a paragraph, which may be filled again.
 */
const FILLABLE: readonly LineKind[] = ['item', 'plain', 'tag'];

/**
 * Whether a unit is a paragraph that may be filled again.
 */
const isFillable = (unit: Unit): boolean => {
  return Array.contains(FILLABLE, unit.kind);
};

/**
 * The physical line of a body line.
 */
const physical = ({ frame, text }: CommentLine): string => {
  return String.concat(frame, text);
};

/**
 * The physical lines of a unit as they are written.
 */
const writtenLines = (unit: Unit): readonly string[] => {
  return Array.map(unit.lines, ({ line }) => {
    return physical(line);
  });
};

/**
 * Whether a line is the first of its unit, which opens with the unit's marker.
 */
const isFirstOf = (unit: Unit, { index }: KindedLine): boolean => {
  return Option.exists(Array.head(unit.lines), (first) => {
    return first.index === index;
  });
};

/**
 * What stands before the words of a line: the marker of a unit's first line, the hanging indent of the others.
 */
const openingOf = (unit: Unit, kinded: KindedLine): string => {
  if (isFirstOf(unit, kinded)) {
    return markerOf(kinded.line.text);
  }

  return String.repeat(' ', unit.hanging);
};

/**
 * Whether a line of a fillable unit is past the width and a break could shorten it:
 * it holds two words or more, and its first word fits beside what stands before it.
 */
const isBreakable = (unit: Unit, kinded: KindedLine): boolean => {
  if (String.length(physical(kinded.line)) <= COMMENT_WIDTH) {
    return false;
  }

  const before = String.length(kinded.line.frame) + String.length(openingOf(unit, kinded));
  const words = fillWords(wordsOf(String.slice(kinded.line.text, isFirstOf(unit, kinded) ? String.length(openingOf(unit, kinded)) : 0)));

  return (
    Predicate.isTupleOfAtLeast(words, 2) &&
    Option.exists(Array.head(words), (first) => {
      return before + String.length(first) <= COMMENT_WIDTH;
    })
  );
};

/**
 * The lines of a unit that are past the width and that a break could shorten; none for a unit that is left as it is.
 */
const breakableLines = (unit: Unit): readonly KindedLine[] => {
  if (!isFillable(unit)) {
    return [];
  }

  return Array.filter(unit.lines, (kinded) => {
    return isBreakable(unit, kinded);
  });
};

/**
 * The indexes of the lines of a comment's body that are past the width and that a break could shorten: the lines of a
 * paragraph, list item or tag of two words or more. A line that is one word (an address), a line of a code fence, an
 * `@example`, a table, a heading or aligned columns, and a line indented as an example is left alone.
 */
export const overWidthLines = (lines: readonly CommentLine[]): readonly number[] => {
  return Array.flatMap(unitsOf(lines), (unit) => {
    return Array.map(breakableLines(unit), ({ index }) => {
      return index;
    });
  });
};

/**
 * How many of the words of a filling, from the first, fit on its next line within
 * a width: at least one, since a word wider than a line stands on one of its own.
 */
const wordsThatFit = ({ opening, words }: Filling, limit: number): number => {
  const widths = Array.scan(words, String.length(opening) - 1, (width, word) => {
    return width + 1 + String.length(word);
  });

  const fitting = Array.filter(Array.drop(widths, 1), (width) => {
    return width <= limit;
  });

  return Number.max(1, Array.length(fitting));
};

/**
 * The next line of a filling and what is left to fill, none when every word is placed.
 */
const nextLine = (continuation: string, limit: number) => {
  return (filling: Filling): Option.Option<readonly [string, Filling]> => {
    const { opening, words } = filling;

    if (!Array.isReadonlyArrayNonEmpty(words)) {
      return Option.none();
    }

    const count = wordsThatFit(filling, limit);

    return Option.some(
      Tuple.make(String.concat(opening, Array.join(Array.take(words, count), ' ')), {
        opening: continuation,
        words: Array.drop(words, count),
      }),
    );
  };
};

/**
 * The lines of a unit filled again with the words of all its lines, each word on the first line it fits within a
 * width. The first line opens with the frame and the marker, the others with the frame and the hanging indent.
 */
const fillUnit = (unit: Unit, first: KindedLine, limit: number): readonly string[] => {
  const marker = openingOf(unit, first);
  const continuation = String.concat(first.line.frame, String.repeat(' ', unit.hanging));

  const words = Array.flatMap(unit.lines, (kinded) => {
    if (isFirstOf(unit, kinded)) {
      return wordsOf(String.slice(kinded.line.text, String.length(marker)));
    }

    return wordsOf(kinded.line.text);
  });

  return Array.unfold(
    {
      opening: String.concat(first.line.frame, marker),
      words: fillWords(words),
    },
    nextLine(continuation, limit),
  );
};

/**
 * The lines of a unit filled again so that they end near each other: as few
 * lines as the width allows, each no longer than it takes for that number.
 */
const balancedLines = (unit: Unit, first: KindedLine): readonly string[] => {
  const widest = fillUnit(unit, first, COMMENT_WIDTH);

  const layouts = Array.takeWhile(
    Array.makeBy(COMMENT_WIDTH, (narrower) => {
      return fillUnit(unit, first, COMMENT_WIDTH - narrower);
    }),
    (lines) => {
      return Array.length(lines) === Array.length(widest);
    },
  );

  return Option.getOrElse(Array.last(layouts), Function.constant(widest));
};

/**
 * Whether the last line of a unit alone is shorter than half its widest one. A line
 * cut short before the last was cut on purpose, so such a unit is left as it is.
 */
const endsShort = ({ lines }: Unit): boolean => {
  const widths = Array.map(lines, ({ line }) => {
    return pipe(line.text, String.trim, String.length);
  });

  if (!Array.isReadonlyArrayNonEmpty(widths)) {
    return false;
  }

  const half = Array.max(widths, Number.Order) / 2;

  return (
    Array.lastNonEmpty(widths) < half &&
    Array.every(Array.initNonEmpty(widths), (width) => {
      return width >= half;
    })
  );
};

/**
 * Whether the lines of a unit are out of balance: its last one is short, and other breaks would even them out.
 */
const isUnbalanced = (unit: Unit): boolean => {
  if (!isFillable(unit) || !endsShort(unit)) {
    return false;
  }

  return Option.exists(Array.head(unit.lines), (first) => {
    return Array.join(balancedLines(unit, first), '\n') !== Array.join(writtenLines(unit), '\n');
  });
};

/**
 * The indexes of the lines that end a paragraph, list item or tag with less than half the width of its widest line,
 * down to a single word, where other breaks would even the lines out.
 */
export const strayLines = (lines: readonly CommentLine[]): readonly number[] => {
  return Array.flatMap(unitsOf(lines), (unit) => {
    if (!isUnbalanced(unit)) {
      return [];
    }

    return pipe(
      Array.takeRight(unit.lines, 1),
      Array.map(({ index }) => {
        return index;
      }),
    );
  });
};

/**
 * The physical lines of a unit, balanced where it holds a line past the width
 * that a break could shorten or ends in a stray one, and as they are otherwise.
 */
const unitLines = (unit: Unit): readonly string[] => {
  const first = Array.head(unit.lines);

  if (Option.isSome(first) && (Array.isReadonlyArrayNonEmpty(breakableLines(unit)) || isUnbalanced(unit))) {
    return balancedLines(unit, first.value);
  }

  return writtenLines(unit);
};

/**
 * The physical lines of a comment's body with each paragraph, list item or tag balanced
 * that holds a line past the width or ends in a stray one, and every other line as it is.
 */
export const rewrapLines = (lines: readonly CommentLine[]): readonly string[] => {
  return Array.flatMap(unitsOf(lines), unitLines);
};
