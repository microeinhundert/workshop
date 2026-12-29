import { checkConstructor, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, Iterable, pipe, String } from 'effect';

import { isChangelog, ownDocuments } from '#src/shared/lib/own-documents.ts';

/**
 * The most words a document may hold. It is a ceiling that catches a document
 * retelling the code, not a target: most documents hold a fraction of it.
 */
const LIMIT = 2500;

/**
 * How to shorten a document: by deletion, before it is split.
 */
const FIX = 'Delete what the code or another document already says, and move a reason to a comment at the code it explains (docs/conventions/documentation.md#keeping-it-small); split the document only where its parts serve different tasks.';

/**
 * A word: a run without white space that holds a letter or a digit, so a table's
 * pipes and dashes, a heading's marks and a list's bullets count as none.
 */
const WORD = /[^\s\p{L}\p{N}]*[\p{L}\p{N}]\S*/gu;

/**
 * The documents whose length something else decides: a glossary grows with its terms,
 * each of them needed, and a page of a docs site is as long as the product's user needs.
 */
const UNLIMITED = /(?:^|\/)(?:GLOSSARY\.md$|apps\/docs\/content\/)/u;

/**
 * Whether the limit holds for a document.
 */
const isLimited = (path: string): boolean => {
  return !isChangelog(path) && !UNLIMITED.test(path);
};

/**
 * Builds the `document-length` Check: no Markdown document the repository writes for its
 * contributors, its agents or the users of a package holds more than 2500 words, since the code is
 * the single source of truth and a longer document mostly retells it. Changelogs, glossaries, the
 * pages of a docs site and vendored skills are left out. It reports each longer document by its path.
 */
export const DOCUMENT_LENGTH_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(
          Array.flatMap(ownDocuments(context.files), ({ path, text }) => {
            const words = pipe(text, String.matchAll(WORD), Iterable.size);

            if (!isLimited(path) || words <= LIMIT) {
              return [];
            }

            return [
              {
                fix: FIX,
                message: `${path} holds ${words} words, over the ${LIMIT} a document may hold.`,
                subject: path,
              },
            ];
          }),
        );
      },
    };
  },
  name: 'document-length',
  options: NoOptionsSchema,
});
