import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * The start of a version's heading in a Changesets changelog, and of the next one's that ends its entry.
 */
const VERSION_HEADING = '## ';

/**
 * A version's entry in a Changesets `CHANGELOG.md`: the lines below its `## <version>` heading up to the next
 * version's, trimmed; none where the changelog has no heading for it or the entry is empty.
 */
export const changelogSection = (text: string, version: string) => {
  const lines = String.split(text, '\n');

  return pipe(
    Array.findFirstIndex(lines, (line) => {
      return String.trimEnd(line) === String.concat(VERSION_HEADING, version);
    }),
    Option.map((heading) => {
      return Array.drop(lines, heading + 1);
    }),
    Option.map(Array.takeWhile(Predicate.not(String.startsWith(VERSION_HEADING)))),
    Option.map((entry) => {
      return String.trim(Array.join(entry, '\n'));
    }),
    Option.filter(String.isNonEmpty),
  );
};

/**
 * The body of a GitHub Release whose changelog has no entry for its version.
 */
export const missingEntryBody = (version: string) => {
  return `No changelog entry for ${version}.`;
};
