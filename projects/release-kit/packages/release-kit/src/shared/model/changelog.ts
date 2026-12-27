import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * The start of a version's heading in a `CHANGELOG.md` Changesets writes, and of the next one's that ends its section.
 */
const VERSION_HEADING = '## ';

/**
 * A line that holds only spaces and tabs.
 */
const WHITESPACE_ONLY = /^[ \t]+$/gmu;

/**
 * A `CHANGELOG.md` with every line of only whitespace emptied. Changesets' changelog modules indent each line after a
 * summary's first by two spaces, blank lines included, and a formatter rejects the trailing whitespace that leaves; the
 * other lines keep their indentation, which nests them under the entry's list item.
 */
export const withBlankLinesEmptied = (changelog: string) => {
  return pipe(changelog, String.replaceAll(WHITESPACE_ONLY, ''));
};

/**
 * A version's section of a `CHANGELOG.md` Changesets writes: the lines below its `## <version>` heading up to the next
 * version's, trimmed; none where the changelog has no heading for it or nothing stands below the heading.
 */
export const changelogSection = (changelog: string, version: string) => {
  const lines = String.split(changelog, '\n');
  const heading = String.concat(VERSION_HEADING, version);

  return pipe(
    Array.findFirstIndex(lines, (line) => {
      return String.trimEnd(line) === heading;
    }),
    Option.map((index) => {
      return pipe(Array.drop(lines, index + 1), Array.takeWhile(Predicate.not(String.startsWith(VERSION_HEADING))), Array.join('\n'), String.trim);
    }),
    Option.filter(String.isNonEmpty),
  );
};
