import { Array, Option } from 'effect';

import { type CommentFinding, isOfLayout } from '#src/features/comments/model/comment-finding.ts';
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
 * The files checked with only what is wrong in the layout of their comments.
 */
export const withLayoutAlone = (files: readonly CheckedFile[]): readonly CheckedFile[] => {
  return Array.map(files, ({ file, findings }) => {
    return {
      file,
      findings: Array.filter(findings, isOfLayout),
    };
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
 * Every finding as the check prints it, a line each:
 * `<file>:<line> <rule>: <what is wrong and what to write>`, and `(--fix)` where the fixer writes it.
 */
export const findingLines = (files: readonly CheckedFile[]): readonly string[] => {
  return Array.flatMap(files, ({ file, findings }) => {
    return Array.map(findings, ({ fixable, line, message, rule }) => {
      return `${file}:${line} ${rule}: ${message}${Option.isSome(fixable) ? ' (--fix)' : ''}`;
    });
  });
};

/**
 * The verdict on files that have something wrong: how much, in how many
 * of them, and how much of it `--fix` settles with the given arguments.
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
 * What a check of the layout alone says of the whole source where it holds, with the command for the other rules: how
 * much these find is not said, since a passing run that lists problems reads as if they were its own.
 */
export const layoutHolds = (files: readonly CheckedFile[]) => {
  return `comments: every comment of the ${counted(Array.length(files), 'file')} of Source/ and Shaders/ is laid out as it should be. What the other rules find is not part of this check: \`npm run -s comments -- Source Shaders\` lists it.`;
};
