import { Array, Option, pipe, Record, String } from 'effect';

import type { CommentFinding } from '#src/features/comments/model/comment-finding.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * A file checked, relative to the stage's folder, with what is wrong in it.
 */
export interface CheckedFile {
  readonly file: string;
  readonly findings: readonly CommentFinding[];
}

/**
 * What is wrong in every file checked.
 */
export const allFindings = (files: readonly CheckedFile[]): readonly CommentFinding[] => {
  return Array.flatMap(files, ({ findings }) => {
    return findings;
  });
};

/**
 * How many findings `--fix` settles.
 */
const fixableAmong = (findings: readonly CommentFinding[]) => {
  return Array.countBy(findings, ({ fixable }) => {
    return Option.isSome(fixable);
  });
};

/**
 * How many of the files checked have something wrong.
 */
const carelessAmong = (files: readonly CheckedFile[]) => {
  return Array.countBy(files, ({ findings }) => {
    return Array.isReadonlyArrayNonEmpty(findings);
  });
};

/**
 * Every finding as the check prints it, a line each: `<file>:<line> <rule>: <what is wrong and what to write>`, and
 * `(--fix)` where the fixer writes it.
 */
export const findingLines = (files: readonly CheckedFile[]): readonly string[] => {
  return Array.flatMap(files, ({ file, findings }) => {
    return Array.map(findings, ({ fixable, line, message, rule }) => {
      return `${file}:${line} ${rule}: ${message}${Option.isSome(fixable) ? ' (--fix)' : ''}`;
    });
  });
};

/**
 * The verdict on files that have something wrong: how much, in how many of them, and how much of it `--fix` settles
 * with the given arguments.
 */
export const failureMessage = (files: readonly CheckedFile[], fixArguments: string) => {
  const findings = allFindings(files);
  const fixable = fixableAmong(findings);
  const verdict = `comments: ${counted(Array.length(findings), 'problem')} in ${carelessAmong(files)} of ${counted(Array.length(files), 'file')}, listed above`;

  if (fixable === 0) {
    return `${verdict}.`;
  }

  return `${verdict}; \`npm run -s comments -- --fix ${fixArguments}\` settles ${fixable} of them.`;
};

/**
 * How much a rule finds, and how much of it `--fix` settles.
 */
const ruleLine = (rule: string, findings: readonly CommentFinding[]) => {
  const count = `  ${rule}: ${Array.length(findings)}`;
  const fixable = fixableAmong(findings);

  if (fixable === 0) {
    return count;
  }

  return `${count}, ${fixable} of them settled by --fix`;
};

/**
 * What a check that only counts says of the whole source: how much is wrong, with the command that lists it, and a
 * line for each rule, by its name.
 */
export const summaryLines = (files: readonly CheckedFile[]): readonly string[] => {
  const findings = allFindings(files);

  const rules = pipe(
    findings,
    Array.groupBy(({ rule }): string => {
      return rule;
    }),
    Record.toEntries,
    Array.map(([rule, ofRule]) => {
      return ruleLine(rule, ofRule);
    }),
    Array.sort(String.Order),
  );

  return [
    `comments: ${counted(Array.length(findings), 'problem')} in ${carelessAmong(files)} of the ${counted(Array.length(files), 'file')} of Source/ and Shaders/, counted and not failed on; \`npm run -s comments -- Source Shaders\` lists them:`,
    ...rules,
    '  --fix writes no C#: the comments of a .cs file are written by hand',
  ];
};
