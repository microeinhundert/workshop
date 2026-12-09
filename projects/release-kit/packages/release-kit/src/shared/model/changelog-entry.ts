import { Array, Function, Option, pipe, Predicate, String } from 'effect';

/**
 * The start of a version's section in a `CHANGELOG.md` Changesets writes.
 */
const SECTION = '## ';

/**
 * The entry of a version in a `CHANGELOG.md` Changesets writes: the lines below its `## <version>` heading up to the next
 * version's heading, trimmed; empty when the changelog has no section for the version.
 */
export const changelogEntry = (changelog: string, version: string) => {
  const lines = String.split(changelog, '\n');
  const heading = String.concat(SECTION, version);

  return pipe(
    Array.findFirstIndex(lines, (line) => {
      return String.trimEnd(line) === heading;
    }),
    Option.map((index) => {
      return pipe(Array.drop(lines, index + 1), Array.takeWhile(Predicate.not(String.startsWith(SECTION))), Array.join('\n'), String.trim);
    }),
    Option.getOrElse(Function.constant('')),
  );
};
