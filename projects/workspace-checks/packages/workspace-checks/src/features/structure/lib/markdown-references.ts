import { Array, HashSet, pipe, Record, String } from 'effect';

import type { Finding } from '#src/features/check/model/check.ts';
import type { TextLine } from '#src/features/structure/lib/markdown-text.ts';
import { fileLines } from '#src/features/structure/lib/name-lines.ts';

/**
 * The label of a link that a reference-style definition gives its target (`[text][label]`).
 * A bracket right after a word reads an element of a list, and is no link.
 */
const REFERENCE = /(?<![\w\])])\[[^[\]]+\]\[(?<label>[^[\]^][^[\]]*)\]/gu;

/**
 * The label a reference-style definition gives a target.
 */
const DEFINED_LABEL = /^ {0,3}\[(?<label>[^\]]+)\]:\s*\S/gu;

/**
 * A label as it is compared: in lower case, each run of white space one space.
 */
const normalisedLabel = (label: string): string => {
  return pipe(label, String.trim, String.replaceAll(/\s+/gu, ' '), String.toLowerCase);
};

/**
 * The labels a pattern finds on one line, compared as labels are.
 */
const labelsOn = (text: string, pattern: RegExp): readonly string[] => {
  return pipe(
    [...pipe(text, String.matchAll(pattern))],
    Array.flatMapNullishOr((match) => {
      return match.groups?.label;
    }),
    Array.map(normalisedLabel),
  );
};

/**
 * A label a link uses that nothing defines, with the line of the link.
 */
interface MissingLabel {
  readonly label: string;
  readonly line: number;
}

/**
 * The labels the links of a text use and no definition of it gives a target.
 */
const missingLabels = (lines: readonly TextLine[]): readonly MissingLabel[] => {
  const defined = HashSet.fromIterable(
    Array.flatMap(lines, ({ text }) => {
      return labelsOn(text, DEFINED_LABEL);
    }),
  );

  return Array.flatMap(lines, ({ line, text }) => {
    const labels = Array.filter(labelsOn(text, REFERENCE), (label) => {
      return !HashSet.has(defined, label);
    });

    return Array.map(labels, (label) => {
      return {
        label,
        line,
      };
    });
  });
};

/**
 * The links whose label no definition of the file gives a target: one finding per
 * label, with the lines it is on. Such a link shows its brackets to the reader.
 */
export const undefinedReferences = (file: string, lines: readonly TextLine[]): readonly Finding[] => {
  const byLabel = Array.groupBy(missingLabels(lines), ({ label }) => {
    return label;
  });

  return Array.map(Record.toEntries(byLabel), ([label, found]) => {
    const places = Array.map(found, ({ line }) => {
      return line;
    });

    return {
      fix: 'Define the label with a line `[<label>]: <target>`, or write the target into the link.',
      message: `${fileLines(file, places)} links by the label [${label}], which the file does not define.`,
      subject: `${file} references [${label}]`,
    };
  });
};
