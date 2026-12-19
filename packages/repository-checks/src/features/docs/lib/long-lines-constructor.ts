import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, String } from 'effect';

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
 * Whether a path is a changelog, which a release tool writes.
 */
const isChangelog = (path: string): boolean => {
  return path === 'CHANGELOG.md' || String.endsWith(path, '/CHANGELOG.md');
};

/**
 * Builds the `long-lines` Check: no line of a Markdown or MDX document the repository writes holds more than 1000
 * characters, since a reader and a diff cannot take in a paragraph of that length as one line. Vendored skills and
 * changelogs are left out, and a symbolic link is no file of the Check's input. It reports each such line, by the
 * document's path and the line number.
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
              if (String.length(content) <= LIMIT) {
                return [];
              }

              return [
                {
                  fix: FIX,
                  message: `Line ${index + 1} of ${path} is ${String.length(content)} characters long, over the ${LIMIT} a document line may hold.`,
                  subject: `${path}:${index + 1}`,
                },
              ];
            });
          }),
        );
      },
    };
  },
  name: 'long-lines',
  options: NoOptionsSchema,
});
