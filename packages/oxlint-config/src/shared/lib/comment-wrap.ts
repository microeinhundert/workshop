import { Array, Number, Option, Predicate, String, Tuple } from 'effect';

import { type CommentLine, type KindedLine, type LineKind, markerOf, type Unit, unitsOf, wordsOf } from './comment-units.ts';

/**
 * The width a comment line stays within, frame included: the width the prose of the repository is wrapped at, which the
 * formatter does not enforce for comments.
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
 * Whether a line of a fillable unit is past the width and a break could shorten it: it holds two words or more, and its
 * first word fits beside what stands before it.
 */
const isBreakable = (unit: Unit, kinded: KindedLine): boolean => {
  if (String.length(physical(kinded.line)) <= COMMENT_WIDTH) {
    return false;
  }

  const before = String.length(kinded.line.frame) + String.length(openingOf(unit, kinded));
  const words = wordsOf(String.slice(kinded.line.text, isFirstOf(unit, kinded) ? String.length(openingOf(unit, kinded)) : 0));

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
 * How many of the words, from the first, fit on a line that opens with the given text: at least one, since a word wider
 * than a line stands on one of its own.
 */
const wordsThatFit = (opening: string, words: readonly string[]): number => {
  const widths = Array.scan(words, String.length(opening) - 1, (width, word) => {
    return width + 1 + String.length(word);
  });

  const fitting = Array.filter(Array.drop(widths, 1), (width) => {
    return width <= COMMENT_WIDTH;
  });

  return Number.max(1, Array.length(fitting));
};

/**
 * The next line of a filling and what is left to fill, none when every word is placed.
 */
const nextLine = (continuation: string) => {
  return ({ opening, words }: Filling): Option.Option<readonly [string, Filling]> => {
    if (!Array.isReadonlyArrayNonEmpty(words)) {
      return Option.none();
    }

    const count = wordsThatFit(opening, words);

    return Option.some(
      Tuple.make(String.concat(opening, Array.join(Array.take(words, count), ' ')), {
        opening: continuation,
        words: Array.drop(words, count),
      }),
    );
  };
};

/**
 * The lines of a unit filled again with the words of all its lines, each word on the first line it fits within the
 * width. The first line opens with the frame and the marker, the others with the frame and the hanging indent.
 */
const fillUnit = (unit: Unit, first: KindedLine): readonly string[] => {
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
      words,
    },
    nextLine(continuation),
  );
};

/**
 * The physical lines of a unit, filled again when it holds a line that is past the width and that a break could
 * shorten, and as they are otherwise.
 */
const unitLines = (unit: Unit): readonly string[] => {
  const first = Array.head(unit.lines);

  if (Option.isSome(first) && Array.isReadonlyArrayNonEmpty(breakableLines(unit))) {
    return fillUnit(unit, first.value);
  }

  return Array.map(unit.lines, ({ line }) => {
    return physical(line);
  });
};

/**
 * The physical lines of a comment's body with each paragraph, list item or tag that holds a line past the width filled
 * again to the width, and every other line as it is.
 */
export const rewrapLines = (lines: readonly CommentLine[]): readonly string[] => {
  return Array.flatMap(unitsOf(lines), unitLines);
};
