import { type Location, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Chunk, Function, Match, Option, pipe, Predicate, Record, Result, String } from 'effect';

import { type GitInvocation, gitInvocation } from '#src/shared/model/git-invocation.ts';
import { type ScreenedCommand, screenedCommands } from '#src/shared/model/screened-commands.ts';

/**
 * Where a git command works: the folder it runs in (after `-C`), and the git dir and work tree it was pointed at
 * (`--git-dir`, `--work-tree`, `GIT_DIR`, `GIT_WORK_TREE`), all absolute.
 */
export interface GitLocation {
  readonly folder: string;
  readonly gitDir: Option.Option<string>;
  readonly workTree: Option.Option<string>;
}

/**
 * A git command of a screened command line: the command, its invocation read past git's global options, and where it
 * works; none when the line moves it somewhere that cannot be followed.
 */
interface GitCommand {
  readonly command: ScreenedCommand;
  readonly invocation: GitInvocation;
  readonly location: Option.Option<GitLocation>;
}

/**
 * A path made absolute against a folder and normalised: `.` and empty segments dropped, `..` climbing one folder.
 */
export const resolvedPath = (folder: string, path: string) => {
  const joined = pipe(path, String.startsWith('/')) ? path : `${folder}/${path}`;

  const segments = Array.reduce(String.split(joined, '/'), Chunk.empty<string>(), (kept, segment) => {
    return Match.value(segment).pipe(
      Match.when('..', () => {
        return Chunk.dropRight(kept, 1);
      }),
      Match.whenOr('', '.', Function.constant(kept)),
      Match.orElse(() => {
        return Chunk.append(kept, segment);
      }),
    );
  });

  return String.concat('/', Array.join(segments, '/'));
};

/**
 * The values given to one of git's global options, in the order written.
 */
const optionValues = (invocation: GitInvocation, name: string) => {
  return Array.filterMap(invocation.options, (option) => {
    if (option.name !== name) {
      return Result.failVoid;
    }

    return Result.fromOption(option.value, Function.constVoid);
  });
};

/**
 * Whether a path still holds what the shell replaces (`$X`, `$(…)`, a backtick, a leading `~`) once the values the
 * parser knows stand in its words: one whose value it could not know. A path that holds a `$` of its own (`'$x'`) reads
 * as unknown too.
 */
const unknownPath = (path: string) => {
  if (pipe(path, String.startsWith('~'))) {
    return true;
  }

  return pipe(path, String.includes('$')) || pipe(path, String.includes('`'));
};

/**
 * The words of a command with the value the parser knows in place of each word, else as written: what reads where a
 * command works, as the shell would see it.
 */
const locatedWords = (command: ScreenedCommand) => {
  return Array.map(command.words, (text, index) => {
    return pipe(Array.get(command.values, index), Option.flatten, Option.getOrElse(Function.constant(text)));
  });
};

/**
 * The folder a git command runs in: its shell folder moved by each `-C`; an absolute `-C` places a command whose shell
 * folder is unknown, and one whose value cannot be known ({@link unknownPath}) leaves it unplaced.
 */
const gitFolder = (cwd: Option.Option<string>, invocation: GitInvocation) => {
  return Array.reduce(optionValues(invocation, '-C'), cwd, (folder, target) => {
    if (String.isEmpty(target)) {
      return folder;
    }

    if (unknownPath(target)) {
      return Option.none();
    }

    if (pipe(target, String.startsWith('/'))) {
      return Option.some(resolvedPath('/', target));
    }

    return Option.map(folder, (known) => {
      return resolvedPath(known, target);
    });
  });
};

/**
 * The git invocation of a command as the shell would see its words: the values the parser knows in place of them.
 */
const locatedInvocation = (command: ScreenedCommand) => {
  return gitInvocation(Array.drop(locatedWords(command), 1));
};

/**
 * The folder a git command of a screened line runs in, its `-C` read through the values the parser knows.
 */
export const gitCommandFolder = (command: ScreenedCommand) => {
  return gitFolder(command.cwd, locatedInvocation(command));
};

/**
 * The path a git option (`--git-dir`) or, without one, a variable of the command (`GIT_DIR`) gives, against the
 * command's folder; an absolute one stands even where the folder is unknown, and none stands whose value cannot be
 * known.
 */
const pointedPath = (command: GitCommandParts, option: string, variable: string) => {
  const given = Option.orElse(Array.last(optionValues(command.invocation, option)), () => {
    return Record.get(command.command.environment, variable);
  });

  return Option.flatMap(Option.filter(given, Predicate.not(unknownPath)), (path) => {
    if (pipe(path, String.startsWith('/'))) {
      return Option.some(resolvedPath('/', path));
    }

    return Option.map(command.folder, (folder) => {
      return resolvedPath(folder, path);
    });
  });
};

/**
 * What locating a git command reads: the command, its invocation with the values the parser knows and its folder.
 */
interface GitCommandParts {
  readonly command: ScreenedCommand;
  readonly folder: Option.Option<string>;
  readonly invocation: GitInvocation;
}

/**
 * Where a git command works; with an unknown folder, its git dir stands in for it when that is absolute.
 */
const gitLocation = (parts: GitCommandParts): Option.Option<GitLocation> => {
  const gitDir = pointedPath(parts, '--git-dir', 'GIT_DIR');
  const workTree = pointedPath(parts, '--work-tree', 'GIT_WORK_TREE');

  const folder = Option.orElse(parts.folder, Function.constant(gitDir));

  return Option.map(folder, (known) => {
    return {
      folder: known,
      gitDir,
      workTree,
    };
  });
};

/**
 * The git commands a Bash command line would run, in the order written, each with its invocation and where it works,
 * from the given start (the payload's `cwd`).
 */
export const gitCommands = (commandLine: string, start: Location): readonly GitCommand[] => {
  return Array.filterMap(screenedCommands(commandLine, start), (command) => {
    const program = Option.map(Array.head(command.words), programName);

    if (!Option.contains(program, 'git')) {
      return Result.failVoid;
    }

    const located = locatedInvocation(command);

    return Result.succeed<GitCommand>({
      command,
      invocation: gitInvocation(Array.drop(command.words, 1)),
      location: gitLocation({
        command,
        folder: gitFolder(command.cwd, located),
        invocation: located,
      }),
    });
  });
};
