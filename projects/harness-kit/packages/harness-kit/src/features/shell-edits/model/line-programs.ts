import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Result } from 'effect';

import { copyDestination, replacesFiles } from '#src/features/protection/model/copy-targets.ts';
import { editsInPlaceOnly, filesInPlace, filtersOnly } from '#src/features/protection/model/stream-edits.ts';
import { gitMove } from '#src/features/shell-edits/model/git-moves.ts';
import { toldArguments, toldPath } from '#src/features/shell-edits/model/told-words.ts';
import type { ScreenedCommand } from '#src/shared/model/screened-commands.ts';

/**
 * Files a line names, each by its absolute path, none where the line does not tell it.
 */
export type LineFiles = readonly Option.Option<string>[];

/**
 * What a program moves or copies: the files and folders it takes, and the
 * one it puts them at or in, each none where the line does not tell it.
 */
export interface LineCopy {
  readonly sources: LineFiles;
  readonly target: Option.Option<string>;
}

/**
 * What a program does with files, as its name and its arguments say: it writes what it reads
 * into those it is given (`tee`), edits those it is given in place (`sed -i`), only filters
 * what it reads (`sed` without `-i`), or runs code of its own, which may write any (`python3`).
 */
type ProgramRole = 'edits-in-place' | 'filters' | 'runs-code' | 'writes-input';

/**
 * A program a line runs, by its name without a folder: its role, the files
 * it is given to write, for one that writes no other, and what it copies.
 */
export interface LineProgram {
  readonly copy: Option.Option<LineCopy>;
  readonly given: LineFiles;
  readonly name: string;
  readonly role: ProgramRole;
}

/**
 * A command of a line as this module reads it: its program, by its name without a folder, and its arguments.
 */
interface ReadCommand {
  readonly args: readonly string[];
  readonly command: ScreenedCommand;
  readonly program: string;
}

/**
 * What a command moves or copies as its arguments write it: the sources, the file
 * or folder it puts them at or in, and the folder that relative ones are read from.
 */
interface CopyWords {
  readonly cwd: Option.Option<string>;
  readonly folder: Option.Option<string>;
  readonly sources: readonly string[];
}

/**
 * The programs that write what they read into the files they are given, and into no other.
 */
const INPUT_WRITERS = ['sponge', 'tee'];

/**
 * The role of a command's program.
 */
const roleOf = ({ args, program }: ReadCommand): ProgramRole => {
  if (Array.contains(INPUT_WRITERS, program)) {
    return 'writes-input';
  }

  if (filtersOnly(program, args)) {
    return 'filters';
  }

  if (editsInPlaceOnly(program, args)) {
    return 'edits-in-place';
  }

  return 'runs-code';
};

/**
 * The paths of the arguments that name files for a command that runs in the given folder ({@link toldPath}).
 */
const pathsOf = (folder: Option.Option<string>, files: readonly string[]): LineFiles => {
  return Array.map(files, (file) => {
    return toldPath(folder, file);
  });
};

/**
 * A word that names no file on disk: an option (`-a`), or a process substitution that takes the output (`>(grep x)`).
 */
const NO_FILE = /^(?:-|>\()/u;

/**
 * The files one of the {@link INPUT_WRITERS} is given: each of its arguments that is one.
 */
const inputWriterFiles = ({ args, command }: ReadCommand) => {
  const files = Array.filter(args, (arg) => {
    return !NO_FILE.test(arg);
  });

  return pathsOf(command.cwd, files);
};

/**
 * Whether another program hands a command further arguments,
 * which the line does not tell (`git ls-files | xargs sed -i …`).
 */
const isHandedArguments = ({ command }: ReadCommand) => {
  return Array.some(command.wrappers, ({ argv }) => {
    return Option.exists(Array.head(argv), (word) => {
      return programName(word) === 'xargs';
    });
  });
};

/**
 * The files a stream editor is given to edit in place, with one the line does not
 * tell beside them where another program hands it more or the line gives it none.
 */
const inPlaceFiles = (read: ReadCommand): LineFiles => {
  const files = pathsOf(read.command.cwd, filesInPlace(read.program, read.args));

  if (Array.isReadonlyArrayNonEmpty(files) && !isHandedArguments(read)) {
    return files;
  }

  return Array.append(files, Option.none<string>());
};

/**
 * The files a program of the given role is given to write; none for one that writes no file by its arguments.
 */
const givenFiles = (role: ProgramRole, read: ReadCommand): LineFiles => {
  return Match.value(role).pipe(
    Match.when('edits-in-place', () => {
      return inPlaceFiles(read);
    }),
    Match.when('writes-input', () => {
      return inputWriterFiles(read);
    }),
    Match.whenOr('filters', 'runs-code', Function.constant([])),
    Match.exhaustive,
  );
};

/**
 * What a command moves or copies, as its arguments write it; none for one that does neither.
 */
const copyWords = ({ args, command, program }: ReadCommand): Option.Option<CopyWords> => {
  if (replacesFiles(program)) {
    return Option.some({
      ...copyDestination(program, args),
      cwd: command.cwd,
    });
  }

  if (program !== 'git') {
    return Option.none();
  }

  return gitMove(command, args);
};

/**
 * What a command moves or copies; none for one that does neither. Where another program hands it arguments, these may
 * be a source or the target, and so may one that stands for them (`xargs -I% mv % src`), so the line tells neither. One
 * given no source is given it in the word of its target (`mv a.ts{.tmp,}`), so the line does not tell it.
 */
const copyOf = (read: ReadCommand): Option.Option<LineCopy> => {
  return Option.map(copyWords(read), ({ cwd, folder, sources }): LineCopy => {
    if (isHandedArguments(read)) {
      return {
        sources: [Option.none()],
        target: Option.none(),
      };
    }

    return {
      sources: Array.isReadonlyArrayNonEmpty(sources) ? pathsOf(cwd, sources) : [Option.none()],
      target: Option.flatMap(folder, (target) => {
        return toldPath(cwd, target);
      }),
    };
  });
};

/**
 * The program a command runs; none for a command without words.
 */
const lineProgram = (command: ScreenedCommand) => {
  return Option.map(Array.head(command.words), (word): LineProgram => {
    const read: ReadCommand = {
      args: toldArguments(command),
      command,
      program: programName(word),
    };

    const role = roleOf(read);

    return {
      copy: copyOf(read),
      given: givenFiles(role, read),
      name: read.program,
      role,
    };
  });
};

/**
 * The programs the commands of a line run here: one that runs on a
 * remote host (`ssh host 'sed -i …'`) changes no file of this checkout.
 */
export const linePrograms = (commands: readonly ScreenedCommand[]): readonly LineProgram[] => {
  return Array.filterMap(commands, (command) => {
    if (command.remote) {
      return Result.failVoid;
    }

    return pipe(lineProgram(command), Result.fromOption(Function.constVoid));
  });
};
