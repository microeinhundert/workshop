import { checkConstructor, type CheckContext, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, pipe, String } from 'effect';

import { isChangelog, isDocument, ownDocuments } from '#src/shared/lib/own-documents.ts';
import { ownFiles } from '#src/shared/lib/own-files.ts';
import { proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * How to repair the name of a rule that is gone.
 */
const FIX = 'Name the rule as it is called now, or take the sentence out where the rule is gone.';

/**
 * A backticked name of a lint rule, whose name without the plugin is the first group: any rule
 * of the `house` plugin, and a name without a plugin that starts as the names of rules do. A
 * rule of another plugin may be named because the repository leaves it off, so it is not judged.
 */
const NAMED_RULE = /`(?:house\/([a-z][a-z\d-]*)|((?:no|prefer|require)-[a-z\d-]+))`/gu;

/**
 * A word that may be the name of a rule: lower-case parts joined by hyphens.
 */
const HYPHENATED = /[a-z][a-z\d]*(?:-[a-z\d]+)+/gu;

/**
 * The names of rules a line of a document gives, without their plugin.
 */
const namedRules = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(NAMED_RULE),
    Array.fromIterable,
    Array.flatMapNullishOr((match) => {
      return match[1] ?? match[2];
    }),
  );
};

/**
 * The hyphenated words of the files that are no documents, and of their paths:
 * a rule is a module, a key of a table or an entry of a configuration there.
 */
const codeWords = ({ files }: Pick<CheckContext, 'files'>): HashSet.HashSet<string> => {
  return pipe(
    ownFiles(files),
    Array.filter(({ path }) => {
      return !isDocument(path);
    }),
    Array.flatMap(({ path, text }) => {
      return Array.map([...String.matchAll(path, HYPHENATED), ...String.matchAll(text, HYPHENATED)], ([word]) => {
        return word;
      });
    }),
    HashSet.fromIterable,
  );
};

/**
 * The rules the documents name that no other file does.
 */
const goneRules = (context: Pick<CheckContext, 'files'>) => {
  const words = codeWords(context);

  const documents = Array.filter(ownDocuments(context.files), ({ path }) => {
    return !isChangelog(path);
  });

  return Array.flatMap(documents, ({ path, text }) => {
    return Array.flatMap(proseLines(text), ({ line, text: content }) => {
      const gone = Array.filter(namedRules(content), (rule) => {
        return !HashSet.has(words, rule);
      });

      return Array.map(gone, (rule) => {
        return {
          fix: FIX,
          message: `Line ${line} of ${path} names the lint rule \`${rule}\`, which no file but a document names.`,
          subject: `${path}:${line}`,
        };
      });
    });
  });
};

/**
 * Builds the `rule-names` Check: every lint rule a document names in backticks, as `house/<rule>` or as a name that
 * starts with `no-`, `prefer-` or `require-`, is named by a file that is no document, so a rule that was renamed or
 * deleted leaves no name behind. Changelogs and vendored skills are left out.
 */
export const RULE_NAMES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(goneRules(context));
      },
    };
  },
  name: 'rule-names',
  options: NoOptionsSchema,
});
