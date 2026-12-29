import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, pipe, String } from 'effect';

import { isChangelog, ownDocuments } from '#src/shared/lib/own-documents.ts';
import { type ProseLine, proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * The most characters a line of prose may hold.
 */
const LIMIT = 700;

/**
 * The most characters a table row or a line of a code block may hold: a row holds several cells, and a recorded answer
 * is quoted as it was sent.
 */
const WIDE_LIMIT = 1000;

/**
 * How to shorten a line: split it, with every rule kept as written.
 */
const FIX = 'Split the line into nested sub-items or shorter paragraphs of one idea each, keeping every rule as written.';

/**
 * How to shorten a table row: the formatter pads every row to the widest cell, so the long cell is the one to shorten.
 */
const TABLE_FIX = 'Keep the cell to a short summary and move its detail below the table, in a paragraph or list after it: the formatter pads every row of a table to its widest cell, so one long cell makes every row long.';

/**
 * A line of a Markdown table: its first character after the indentation is a pipe.
 */
const TABLE_ROW = /^\s*\|/u;

/**
 * A table row as its cells hold it, without the padding the formatter adds: the indentation dropped, the spaces around
 * each pipe kept to one and a separator cell's dashes to three, so a short row of a table with one long cell measures
 * short.
 */
const unpaddedRow = (line: string): string => {
  return pipe(String.trim(line), String.replaceAll(/\s+\|/gu, ' |'), String.replaceAll(/\|\s+/gu, '| '), String.replaceAll(/-{3,}/gu, '---'));
};

/**
 * A line of a document, with its number from 1 and whether it lies outside the code blocks.
 */
interface DocumentLine extends ProseLine {
  readonly isProse: boolean;
}

/**
 * The violation of a line over the limit, none for a line within it: a table row is measured by its cells.
 */
const lineViolation = (path: string, { isProse, line, text: content }: DocumentLine) => {
  const isTableRow = TABLE_ROW.test(content);
  const limit = isProse && !isTableRow ? LIMIT : WIDE_LIMIT;
  const measured = String.length(isTableRow ? unpaddedRow(content) : content);

  if (measured <= limit) {
    return [];
  }

  const subject = `${path}:${line}`;

  if (isTableRow) {
    return [
      {
        fix: TABLE_FIX,
        message: `Line ${line} of ${path} is a table row whose cells hold ${measured} characters, over the ${limit} it may hold.`,
        subject,
      },
    ];
  }

  return [
    {
      fix: FIX,
      message: `Line ${line} of ${path} is ${measured} characters long, over the ${limit} it may hold.`,
      subject,
    },
  ];
};

/**
 * Builds the `long-lines` Check: no line of prose in a Markdown or MDX document the repository writes holds more
 * than 700 characters, since a reader and a diff cannot take in a paragraph of that length as one line. A table row and
 * a line of a code block may hold 1000. A table row is measured
 * by its cells without the formatter's padding, since one long cell pads every row of its table to its width. Vendored
 * skills and changelogs are left out, and a symbolic link is no file of the Check's input. It reports each such line,
 * by the document's path and the line number.
 */
export const LONG_LINES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        const documents = Array.filter(ownDocuments(context.files), ({ path }) => {
          return !isChangelog(path);
        });

        return Effect.succeed(
          Array.flatMap(documents, ({ path, text }) => {
            const prose = HashSet.fromIterable(
              Array.map(proseLines(text), ({ line }) => {
                return line;
              }),
            );

            return Array.flatMap(String.split(text, '\n'), (content, index) => {
              return lineViolation(path, {
                isProse: HashSet.has(prose, index + 1),
                line: index + 1,
                text: content,
              });
            });
          }),
        );
      },
    };
  },
  name: 'long-lines',
  options: NoOptionsSchema,
});
