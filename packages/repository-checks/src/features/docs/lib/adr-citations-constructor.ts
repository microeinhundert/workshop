import { checkConstructor, type CheckContext, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, pipe, String } from 'effect';

import { isChangelog } from '#src/shared/lib/own-documents.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * How to repair the citation of a decision record that is gone.
 */
const FIX = 'Cite the decision record that holds the decision now, or say the reason itself where the record is gone.';

/**
 * How to repair a page that names a decision record.
 */
const PAGE_FIX = 'Say what it means for the reader, without the record: a user of the product has no use for the decisions behind it.';

/**
 * A page of a docs site.
 */
const PAGE = /(?:^|\/)apps\/docs\/content\//u;

/**
 * A mention of a decision record, with a number or without.
 */
const MENTION = /\bADRs?\b|\bdocs\/adr\//u;

/**
 * A decision record's path, any folder's `docs/adr/` followed by the record's file, which is the first group.
 */
const DECISION_PATH = /(?:^|\/)docs\/adr\/(\d{4}-[^/]+\.md)$/gu;

/**
 * Decision records cited by their numbers, one or several in a row (`ADR 0032`,
 * `ADR-0032`, `ADRs 0024, 0025 and 0026`): the numbers are the first group.
 */
const CITED_NUMBERS = /\bADRs?[ -](\d{4}(?:(?:, | and | or | to |, and |, or )(?:ADR )?\d{4})*)\b/gu;

/**
 * A decision record cited by its path: the record's file is the first group.
 */
const CITED_FILE = /\badr\/(\d{4}-[\w.-]+\.md)\b/gu;

/**
 * The number of a decision record.
 */
const NUMBER = /\d{4}/gu;

/**
 * The tests, which write repositories of their own with records of their own. The stage's Specs lie in `Tests/` and
 * write none. The pages of a docs site may name no record at all, which `pageMentions` holds them to.
 */
const UNJUDGED = /(?:^|\/)(?:tests|apps\/docs\/content)\//u;

/**
 * The first group of every match of a pattern in a text.
 */
const firstGroups = (text: string, pattern: RegExp): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMapNullishOr((match) => {
      return match[1];
    }),
  );
};

/**
 * The records a line cites, by number or by file. A path gives its record's file alone, which holds its number.
 */
const citedRecords = (text: string): readonly string[] => {
  const numbers = Array.flatMap(firstGroups(text, CITED_NUMBERS), (cited) => {
    return Array.map([...String.matchAll(cited, NUMBER)], ([number]) => {
      return number;
    });
  });

  return Array.dedupe([...numbers, ...firstGroups(text, CITED_FILE)]);
};

/**
 * The citations of decision records that no `docs/adr/` folder holds.
 */
const goneCitations = ({ files, trackedPaths }: Pick<CheckContext, 'files' | 'trackedPaths'>) => {
  const records = Array.flatMap(trackedPaths, (path) => {
    return firstGroups(path, DECISION_PATH);
  });

  const known = HashSet.fromIterable([...records, ...Array.map(records, String.takeLeft(4))]);

  const judged = Array.filter(ownFiles(files), ({ path }) => {
    return !isChangelog(path) && !UNJUDGED.test(path);
  });

  return Array.flatMap(judged, ({ path, text }) => {
    return Array.flatMap(String.split(text, '\n'), (content, index) => {
      const gone = Array.filter(citedRecords(content), (record) => {
        return !HashSet.has(known, record);
      });

      return Array.map(gone, (record) => {
        return {
          fix: FIX,
          message: `Line ${index + 1} of ${path} cites ADR ${record}, which no docs/adr/ folder holds.`,
          subject: `${path}:${index + 1}`,
        };
      });
    });
  });
};

/**
 * The lines of the docs sites' pages that name a decision record, one that exists included.
 */
const pageMentions = ({ files }: Pick<CheckContext, 'files'>) => {
  const pages = Array.filter(ownFiles(files), ({ path }) => {
    return PAGE.test(path);
  });

  return Array.flatMap(pages, ({ path, text }) => {
    return Array.flatMap(String.split(text, '\n'), (content, index) => {
      if (!MENTION.test(content)) {
        return [];
      }

      return [
        {
          fix: PAGE_FIX,
          message: `Line ${index + 1} of ${path} names an ADR on a page that users read.`,
          subject: `${path}:${index + 1}`,
        },
      ];
    });
  });
};

/**
 * Builds the `adr-citations` Check: every decision record that a document, a comment or a configuration cites, by its
 * number (`ADR 0032`) or by its path, is one a `docs/adr/` folder of the repository holds, so a record that is deleted
 * leaves no citation behind. A page of a docs site names no record at all, since its reader is a user. Changelogs,
 * changesets, `tests/` folders and vendored skills are left out.
 */
export const ADR_CITATIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed([...goneCitations(context), ...pageMentions(context)]);
      },
    };
  },
  name: 'adr-citations',
  options: NoOptionsSchema,
});
