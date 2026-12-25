import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe } from 'effect';

import { codeSpan } from '#src/shared/model/printed-text.ts';

/**
 * What the Policy reads of a Bash line: the words of each command it runs, the program first, and the files its
 * redirections open, by absolute path.
 */
export interface EditingLine {
  readonly commands: readonly (readonly string[])[];
  readonly redirected: readonly string[];
}

/**
 * How a line edited the files a note names: through the first editor it runs, or through a redirection.
 */
interface EditedFiles {
  readonly files: readonly string[];
  readonly through: string;
}

/**
 * The name, without a folder, of the first program of the line that is one of the editors.
 */
const editorOf = (line: EditingLine, editors: readonly string[]) => {
  return pipe(
    line.commands,
    Array.flatMap((words) => {
      return pipe(Array.head(words), Option.map(programName), Option.toArray);
    }),
    Array.findFirst((program) => {
      return Array.contains(editors, program);
    }),
  );
};

/**
 * The tracked files a Bash call changed that the line edited through code: all of them where it runs an editor, else
 * those a redirection of the line opens; none where neither holds.
 */
export const editedFiles = (changed: readonly string[], line: EditingLine, editors: readonly string[]): Option.Option<EditedFiles> => {
  const editor = editorOf(line, editors);

  if (Option.isSome(editor)) {
    return Option.some({
      files: changed,
      through: `\`${editor.value}\``,
    });
  }

  const redirected = Array.intersection(changed, line.redirected);

  if (!Array.isReadonlyArrayNonEmpty(redirected)) {
    return Option.none();
  }

  return Option.some({
    files: redirected,
    through: 'a redirection',
  });
};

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
