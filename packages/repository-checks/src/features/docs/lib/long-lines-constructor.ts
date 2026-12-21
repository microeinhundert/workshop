import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, pipe, String } from 'effect';

import { ownDocuments } from '#src/features/docs/lib/own-documents.ts';

/**
 * The most characters a line of a document may hold.
 */
const LIMIT = 1000;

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
 * Whether a path is a changelog, which a release tool writes.
 */
const isChangelog = (path: string): boolean => {
  return path === 'CHANGELOG.md' || String.endsWith(path, '/CHANGELOG.md');
};

/**
 * A table row as its cells hold it, without the padding the formatter adds: the indentation dropped, the spaces around
 * each pipe kept to one and a separator cell's dashes to three, so a short row of a table with one long cell measures
 * short.
 */
const unpaddedRow = (line: string): string => {
  return pipe(String.trim(line), String.replaceAll(/\s+\|/gu, ' |'), String.replaceAll(/\|\s+/gu, '| '), String.replaceAll(/-{3,}/gu, '---'));
};

/**
 * The violation of a line over the limit, none for a line within it: a table row is measured by its cells.
 */
const lineViolation = (path: string, content: string, index: number) => {
  const isTableRow = TABLE_ROW.test(content);
  const measured = String.length(isTableRow ? unpaddedRow(content) : content);

  if (measured <= LIMIT) {
    return [];
  }

  const subject = `${path}:${index + 1}`;

  if (isTableRow) {
    return [
      {
        fix: TABLE_FIX,
        message: `Line ${index + 1} of ${path} is a table row whose cells hold ${measured} characters, over the ${LIMIT} a document line may hold.`,
        subject,
      },
    ];
  }

  return [
    {
      fix: FIX,
      message: `Line ${index + 1} of ${path} is ${measured} characters long, over the ${LIMIT} a document line may hold.`,
      subject,
    },
  ];
};

/**
 * Builds the `long-lines` Check: no line of a Markdown or MDX document the repository writes holds more than 1000
 * characters, since a reader and a diff cannot take in a paragraph of that length as one line. A table row is measured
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
            return Array.flatMap(String.split(text, '\n'), (content, index) => {
              return lineViolation(path, content, index);
            });
          }),
        );
      },
    };
  },
  name: 'long-lines',
  options: NoOptionsSchema,
});
