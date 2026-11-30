import { Array, Function, Number, Order, pipe, Predicate, Result, String } from 'effect';

/**
 * A value a snippet interpolates, written as the template literal writes it.
 */
export type UnindentValue = bigint | boolean | number | string;

/**
 * The line break a snippet's lines are split at and joined with.
 */
const LINE_BREAK = '\n';

/**
 * The indentation a line opens with: its leading spaces and tabs.
 */
const LEADING_INDENTATION = /^[\t ]*/u;

/**
 * The lines of one literal piece of a template: the text before its first line break, then the text after each line
 * break, which starts a line.
 */
type PieceLines = readonly string[];

/**
 * How many spaces and tabs a line opens with.
 */
const indentationOf = (line: string) => {
  return String.length(line) - pipe(line, String.replace(LEADING_INDENTATION, ''), String.length);
};

/**
 * Whether a line holds only spaces and tabs.
 */
const isBlank = (line: string) => {
  return indentationOf(line) === String.length(line);
};

/**
 * The indentations of the lines that start in a piece and hold text: a line holds text when it is not blank, or when it
 * is the piece's last line and a value follows it on the same line.
 */
const pieceIndentations = (lines: PieceLines, followedByValue: boolean) => {
  const starting = Array.drop(lines, 1);

  return Array.filterMap(starting, (line, index) => {
    const opensValue = followedByValue && index === Array.length(starting) - 1;

    if (isBlank(line) && !opensValue) {
      return Result.failVoid;
    }

    return Result.succeed(indentationOf(line));
  });
};

/**
 * A piece with up to `width` spaces and tabs removed from the start of each line it starts.
 */
const stripPiece = (lines: PieceLines, width: number): PieceLines => {
  return Array.map(lines, (line, index) => {
    if (index === 0) {
      return line;
    }

    return pipe(line, String.slice(Number.min(width, indentationOf(line))));
  });
};

/**
 * The lines of a piece without the first, when it is empty and a line break ends it.
 */
const withoutEmptyFirstLine = (lines: PieceLines) => {
  if (Predicate.isTupleOfAtLeast(lines, 2) && String.isEmpty(lines[0])) {
    return Array.drop(lines, 1);
  }

  return lines;
};

/**
 * The lines of a piece without the last, when it is blank and a line break opens it.
 */
const withoutBlankLastLine = (lines: PieceLines) => {
  if (Predicate.isTupleOfAtLeast(lines, 2) && isBlank(Array.lastNonEmpty(lines))) {
    return Array.dropRight(lines, 1);
  }

  return lines;
};

/**
 * The literal pieces of a template with the common indentation of their lines removed, the empty first line and the
 * blank last line dropped.
 */
const unindentPieces = (texts: readonly [string, ...string[]]) => {
  const pieces = Array.map(texts, (text): PieceLines => {
    return String.split(text, LINE_BREAK);
  });

  const width = pipe(
    Array.flatMap(pieces, (lines, index) => {
      return pieceIndentations(lines, index < Array.length(pieces) - 1);
    }),
    Array.match({
      onEmpty: Function.constant(0),
      onNonEmpty: (widths) => {
        return Array.min(widths, Order.Number);
      },
    }),
  );

  const stripped = Array.map(pieces, (lines) => {
    return stripPiece(lines, width);
  });

  const trimmed = pipe(stripped, Array.modifyLastNonEmpty(withoutBlankLastLine), Array.modifyHeadNonEmpty(withoutEmptyFirstLine));

  return Array.map(trimmed, (lines) => {
    return Array.join(lines, LINE_BREAK);
  });
};

/**
 * The two forms of `unindent`: a tag of a template literal, and a function of a text.
 */
interface Unindent {
  (text: string): string;
  (strings: TemplateStringsArray, ...values: readonly UnindentValue[]): string;
}

/**
 * Removes the indentation an inline code snippet takes from the code around it, so a multi-line template literal can be
 * indented with that code: drops the first line when it is empty and the last line when it holds only spaces and tabs,
 * then removes the indentation all other lines share (blank lines aside; the first line counts only when it was
 * dropped). Interpolated values keep their own lines as they are, and a line that opens with a value counts with the
 * indentation before it. Escapes read as the template spells them (`\\n` is a backslash and an `n`).
 *
 * ```ts
 * const config = unindent`
 *   {
 *     "name": "${name}"
 *   }
 * `; // '{\n  "name": "studio"\n}'
 * ```
 *
 * Called as a function, it unindents a text in the same way.
 */
export const unindent: Unindent = (textOrStrings, ...values) => {
  if (Predicate.isString(textOrStrings)) {
    return Array.join(unindentPieces([textOrStrings]), '');
  }

  return globalThis.String.raw(
    {
      raw: unindentPieces(Array.prepend(Array.drop(textOrStrings, 1), textOrStrings[0] ?? '')),
    },
    ...values,
  );
};
