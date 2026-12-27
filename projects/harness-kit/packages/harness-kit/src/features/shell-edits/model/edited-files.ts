import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result, String, Struct } from 'effect';

import { replacesFiles } from '#src/features/protection/model/copy-targets.ts';
import { streamEdit } from '#src/features/protection/model/stream-edits.ts';
import { resolvedPath } from '#src/shared/model/resolved-path.ts';
import type { ScreenedCommand, ScreenedLine } from '#src/shared/model/screened-commands.ts';

/**
 * What the Policy reads of a Bash line: the commands it runs and the files its redirections write.
 */
type EditingLine = Pick<ScreenedLine, 'commands' | 'writes'>;

/**
 * The tracked files a line edited through code, and through what: the first editor it runs that may write any file, or
 * the programs and redirections that wrote just these.
 */
export interface EditedFiles {
  readonly files: readonly string[];
  readonly through: string;
}

/**
 * A command of a line: its program, by its name without a folder, its arguments, and the files it is given where it
 * writes those and no other ({@link GIVEN_FILE_WRITERS}), each by its absolute path, none where the parser does not
 * know it.
 */
interface RunProgram {
  readonly args: readonly string[];
  readonly given: readonly Option.Option<string>[];
  readonly program: string;
}

/**
 * The programs that write what they read into the files they are given, and into no other.
 */
const GIVEN_FILE_WRITERS = ['sponge', 'tee'];

/**
 * The absolute path a word names for a command that runs in the given folder; none for a relative one where the folder
 * is not known.
 */
const pathIn = (folder: Option.Option<string>, word: string) => {
  if (pipe(word, String.startsWith('/'))) {
    return Option.some(resolvedPath('/', word));
  }

  return Option.map(folder, (known) => {
    return resolvedPath(known, word);
  });
};

/**
 * What the shell expands to the names of files in a word (`src/*.ts`, `src/{a,b}.ts`), which the parser keeps as text;
 * a quoted one, which names itself, is taken for one too, since the words come without their quotes.
 */
const FILE_PATTERN = /[*?[{]/u;

/**
 * A word that names no file on disk: an option (`-a`), or a process substitution that takes the output (`>(grep x)`).
 */
const NO_FILE = /^(?:-|>\()/u;

/**
 * The files a command is given: each of its arguments that is one ({@link NO_FILE}), by its absolute path, none where
 * the parser does not know it or the shell expands it ({@link FILE_PATTERN}).
 */
const givenFiles = ({ cwd, values, words }: ScreenedCommand) => {
  const files = Array.zipWith(words, values, (word, value) => {
    if (NO_FILE.test(word)) {
      return Result.failVoid;
    }

    const told = Option.filter(value, (known) => {
      return !FILE_PATTERN.test(known);
    });

    return Result.succeed(
      Option.flatMap(told, (known) => {
        return pathIn(cwd, known);
      }),
    );
  });

  return Array.getSuccesses(Array.drop(files, 1));
};

/**
 * The files a command writes because it is given them; none for a program that is no {@link GIVEN_FILE_WRITERS}.
 */
const givenTo = (program: string, command: ScreenedCommand) => {
  if (!Array.contains(GIVEN_FILE_WRITERS, program)) {
    return [];
  }

  return givenFiles(command);
};

/**
 * The commands a line runs here, each with its program: one that runs on a remote host (`ssh host 'sed -i …'`) changes
 * no file of this checkout.
 */
const programsOf = (line: EditingLine) => {
  const local = Array.filter(line.commands, ({ remote }) => {
    return !remote;
  });

  return Array.filterMap(local, (command) => {
    return pipe(
      Array.head(command.words),
      Option.map((word): RunProgram => {
        const program = programName(word);

        return {
          args: Array.drop(command.words, 1),
          given: givenTo(program, command),
          program,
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
 * Whether a program writes only files the line tells: it writes those it is given, and the parser knows each.
 */
const writesKnownFiles = ({ given, program }: RunProgram) => {
  return Array.contains(GIVEN_FILE_WRITERS, program) && Array.every(given, Option.isSome);
};

/**
 * Whether a line may put what a filter printed in the place of a file: it writes that into a file, by a redirection or
 * a program given one, and moves or copies one (`sed … a.ts > tmp && mv tmp a.ts`).
 */
const placesOutput = (line: EditingLine, programs: readonly RunProgram[]) => {
  const written = [...line.writes, ...Array.flatMap(programs, Struct.get('given'))];

  return (
    Array.isReadonlyArrayNonEmpty(written) &&
    Array.some(programs, ({ program }) => {
      return replacesFiles(program);
    })
  );
};

/**
 * Whether a program may have written any file: not one that writes only files the line tells, and one that only filters
 * just where the line puts its output in a file's place.
 */
const mayWriteAnyFile = (placesFilters: boolean): Predicate.Predicate<RunProgram> => {
  if (placesFilters) {
    return Predicate.not(writesKnownFiles);
  }

  return pipe(Predicate.not(writesKnownFiles), Predicate.and(Predicate.not(onlyFilters)));
};

/**
 * What a line wrote into the files it tells, with the files and through what: each editor that is given files to
 * write, then its redirections.
 */
const toldWrites = (line: EditingLine, editors: readonly RunProgram[]): readonly EditedFiles[] => {
  const given = Array.map(editors, (editor): EditedFiles => {
    return {
      files: Array.getSomes(editor.given),
      through: `\`${editor.program}\``,
    };
  });

  return [
    ...given,
    {
      files: Array.getSomes(line.writes),
      through: 'a redirection',
    },
  ];
};

/**
 * The changed files that are among those a line wrote by name, and through what; none where it wrote none of them.
 */
const toldEdits = (changed: readonly string[], writes: readonly EditedFiles[]): Option.Option<EditedFiles> => {
  const edits = Array.filter(writes, ({ files }) => {
    return Array.isReadonlyArrayNonEmpty(Array.intersection(changed, files));
  });

  if (!Array.isReadonlyArrayNonEmpty(edits)) {
    return Option.none();
  }

  return Option.some({
    files: Array.intersection(changed, Array.flatMap(edits, Struct.get('files'))),
    through: pipe(edits, Array.map(Struct.get('through')), Array.dedupe, Array.join(' and ')),
  });
};

/**
 * The tracked files a Bash call changed that the line edited through code: all of them where it runs an editor that may
 * have written any file, else those that an editor was given to write or a redirection of the line writes; none where
 * neither holds.
 */
export const editedFiles = (changed: readonly string[], line: EditingLine, editors: readonly string[]): Option.Option<EditedFiles> => {
  const programs = programsOf(line);

  const run = Array.filter(programs, ({ program }) => {
    return Array.contains(editors, program);
  });

  const editor = Array.findFirst(run, mayWriteAnyFile(placesOutput(line, programs)));

  if (Option.isSome(editor)) {
    return Option.some({
      files: changed,
      through: `\`${editor.value.program}\``,
    });
  }

  return toldEdits(changed, toldWrites(line, run));
};
