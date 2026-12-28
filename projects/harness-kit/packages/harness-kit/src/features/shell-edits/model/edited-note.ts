import { Array, Function, Option, pipe } from 'effect';

import type { EditedFiles } from '#src/features/shell-edits/model/edited-files.ts';
import { codeSpan } from '#src/shared/model/printed-text.ts';

/**
 * How many files a note names before it counts the rest.
 */
const NAMED_FILES = 10;

/**
 * The files a note names: the first {@link NAMED_FILES}, then how many more.
 */
const fileList = (files: readonly string[]) => {
  const named = pipe(Array.take(files, NAMED_FILES), Array.map(codeSpan), Array.join(', '));

  const rest = files.length - NAMED_FILES;

  if (rest <= 0) {
    return named;
  }

  return `${named} and ${rest} more`;
};

/**
 * The step a note gives where the options name none.
 */
const DEFAULT_STEP = "Change a file's text with the Edit and Write tools instead, so the edit can be reviewed and the hooks that follow an edit see it; `git diff` shows what this call changed.";

/**
 * How many tracked files a note says the call changed.
 */
const fileCount = (count: number) => {
  if (count === 1) {
    return 'a tracked file';
  }

  return `${count} tracked files`;
};

/**
 * The note for the agent after a Bash call that edited tracked files through code: which files (relative to the folder
 * the Policy works in), through what, and the step (the options' `hint`, else the kit's own).
 */
export const editedNote = ({ files, through }: EditedFiles, hint: Option.Option<string>) => {
  const step = Option.getOrElse(hint, Function.constant(DEFAULT_STEP));

  return `This Bash call changed ${fileCount(files.length)} through ${through}: ${fileList(files)}. ${step}`;
};
