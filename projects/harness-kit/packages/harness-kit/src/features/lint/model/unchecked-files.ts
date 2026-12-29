import { Array, Option, pipe, String, Struct } from 'effect';

import { printedLine } from '#src/features/lint/model/finding-folding.ts';
import { FINDING_READERS, type FindingReaderName } from '#src/features/lint/model/finding-readers.ts';

/**
 * Why a linter that exited with 0 did not check every file it was given, and what
 * to do about it, read from what it wrote; none where it says nothing of the
 * kind, and for a linter with no finding shape, whose lines the kit cannot read.
 */
export const uncheckedFiles = (findings: Option.Option<FindingReaderName>, output: string) => {
  return pipe(
    findings,
    Option.flatMap((name) => {
      return FINDING_READERS.get(name).unchecked;
    }),
    Option.filter(({ says }) => {
      return Array.some(String.split(output, '\n'), (line) => {
        return says(printedLine(line).body);
      });
    }),
    Option.map(Struct.get('why')),
  );
};
