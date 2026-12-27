import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result, Struct } from 'effect';

import { replacesFiles } from '#src/features/protection/model/copy-targets.ts';
import { streamEdit } from '#src/features/protection/model/stream-edits.ts';
import { codeSpan } from '#src/shared/model/printed-text.ts';

/**
 * What the Policy reads of a Bash line: the words of each command it runs, the program first, and the files its
 * redirections write, by absolute path, none for one whose path the parser does not know.
 */
export interface EditingLine {
  readonly commands: readonly (readonly string[])[];
  readonly writes: readonly Option.Option<string>[];
}

/**
 * How a line edited the files a note names: through the first editor it runs, or through a redirection.
 */
interface EditedFiles {
  readonly files: readonly string[];
  readonly through: string;
}

/**
 * A command of a line: its program, by its name without a folder, and its arguments.
 */
interface RunProgram {
  readonly args: readonly string[];
  readonly program: string;
}

/**
 * The commands a line runs, each with its program.
 */
const programsOf = (line: EditingLine) => {
  return Array.filterMap(line.commands, (words) => {
    return pipe(
      Array.head(words),
      Option.map((program): RunProgram => {
        return {
          args: Array.drop(words, 1),
          program: programName(program),
        };
      }),
      Result.fromOption(Function.constVoid),
    );
  });
};

/**
 * Whether a program only filters, as its arguments say (`streamEdit`), so it writes no file itself.
 */
const onlyFilters = ({ args, program }: RunProgram) => {
  return Option.contains(streamEdit(program, args), 'filter');
};

/**
 * Whether a line may put what a filter printed in the place of a file: it redirects into a file, and moves or copies
 * one (`sed … a.ts > tmp && mv tmp a.ts`).
 */
const placesOutput = (line: EditingLine, programs: readonly RunProgram[]) => {
  return (
    Array.isReadonlyArrayNonEmpty(line.writes) &&
    Array.some(programs, ({ program }) => {
      return replacesFiles(program);
    })
  );
};

/**
 * The programs of a line that may have written a file: all but those that only filter, and these too where the line
 * puts their output in a file's place.
 */
const writersOf = (line: EditingLine) => {
  const programs = programsOf(line);

  if (placesOutput(line, programs)) {
    return programs;
  }

  return Array.filter(programs, Predicate.not(onlyFilters));
};

/**
 * The name, without a folder, of the first program of the line that is one of the editors and may have written a file.
 */
const editorOf = (line: EditingLine, editors: readonly string[]) => {
  return pipe(
    writersOf(line),
    Array.map(Struct.get('program')),
    Array.findFirst((program) => {
      return Array.contains(editors, program);
    }),
  );
};

/**
 * The tracked files a Bash call changed that the line edited through code: all of them where it runs an editor that may
 * have written them, else those a redirection of the line writes; none where neither holds.
 */
export const editedFiles = (changed: readonly string[], line: EditingLine, editors: readonly string[]): Option.Option<EditedFiles> => {
  const editor = editorOf(line, editors);

  if (Option.isSome(editor)) {
    return Option.some({
      files: changed,
      through: `\`${editor.value}\``,
    });
  }

  const redirected = Array.intersection(changed, Array.getSomes(line.writes));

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
