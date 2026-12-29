import { Array, Function, Option, pipe, String } from 'effect';

import type { CallEdits, EditedFiles } from '#src/features/shell-edits/model/edited-files.ts';
import { codeSpan } from '#src/shared/model/printed-text.ts';

/**
 * How many files each part of a note names before it counts the rest.
 */
const NAMED_FILES = 10;

/**
 * The files a part of a note names: the first {@link NAMED_FILES}, then how many more.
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
 * The step a note that only guesses gives where the options name none:
 * {@link DEFAULT_STEP}, for the case that the program did change the files.
 */
const GUESS_STEP = `If it did, ${String.uncapitalize(DEFAULT_STEP)}`;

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
 * What a note says of the files the line tells it changed: that the call changed them, and through what.
 */
const toldSentence = ({ files, through }: EditedFiles) => {
  return `This Bash call changed ${fileCount(files.length)} through ${through}: ${fileList(files)}.`;
};

/**
 * How a note that only guesses says that files changed.
 */
const changedAlone = (count: number) => {
  return `${String.capitalize(fileCount(count))} changed during this Bash call`;
};

/**
 * How a note says that files changed beside those it names first.
 */
const changedBeside = (count: number) => {
  if (count === 1) {
    return 'Another tracked file changed in the same call';
  }

  return `${count} more tracked files changed in the same call`;
};

/**
 * The pronoun of that many files.
 */
const pronounOf = (count: number) => {
  if (count === 1) {
    return 'it';
  }

  return 'them';
};

/**
 * What a note says of the files whose writer the line does not tell: that
 * they changed, in the given words, and which program may have changed them.
 */
const guessedSentence = ({ files, through }: EditedFiles, changed: (count: number) => string) => {
  return `${changed(files.length)}, and ${through} may have changed ${pronounOf(files.length)}: ${fileList(files)}.`;
};

/**
 * The note for the agent after a Bash call that edited tracked files through code: which files (relative to the folder
 * the Policy works in), through what, and the step (the options' `hint`, else the kit's own). It states what the line
 * tells first, then what is only a guess, as one; none where the call edited nothing.
 */
export const editedNote = ({ guessed, told }: CallEdits, hint: Option.Option<string>): Option.Option<string> => {
  const isGuess = Option.isNone(told);
  const changed = isGuess ? changedAlone : changedBeside;
  const step = isGuess ? GUESS_STEP : DEFAULT_STEP;

  const sentences = Array.getSomes([
    Option.map(told, toldSentence),
    Option.map(guessed, (edit) => {
      return guessedSentence(edit, changed);
    }),
  ]);

  if (!Array.isReadonlyArrayNonEmpty(sentences)) {
    return Option.none();
  }

  return Option.some(Array.join([...sentences, Option.getOrElse(hint, Function.constant(step))], ' '));
};
