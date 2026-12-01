import { type FileRedirection, fileRedirections, invocations, type Location, parse, programName } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { commandArgv } from '#src/shared/model/command-words.ts';
import { gitInvocation } from '#src/shared/model/git-invocation.ts';
import { launchedCommand } from '#src/shared/model/package-launchers.ts';

/**
 * Programs that only read, whatever their arguments; `cd`, `pushd` and `popd` only move the shell.
 */
const READING_PROGRAMS = [
  'basename',
  'cat',
  'cd',
  'cmp',
  'date',
  'df',
  'diff',
  'dirname',
  'du',
  'echo',
  'egrep',
  'fgrep',
  'file',
  'grep',
  'head',
  'jq',
  'ls',
  'popd',
  'printf',
  'pushd',
  'pwd',
  'readlink',
  'realpath',
  'stat',
  'tail',
  'tree',
  'wc',
  'which',
  'whoami',
];

/**
 * The git subcommands that only read.
 */
const READING_GIT_SUBCOMMANDS = ['blame', 'describe', 'diff', 'grep', 'log', 'ls-files', 'rev-parse', 'shortlog', 'show', 'status'];

/**
 * The `find` primaries that run commands or write files.
 */
const WRITING_FIND_PRIMARIES = ['-delete', '-exec', '-execdir', '-fls', '-fprint', '-fprint0', '-fprintf', '-ok', '-okdir'];

/**
 * The redirection operators that read a file instead of writing one.
 */
const READING_OPERATORS = ['<', '<&'];

/**
 * A file descriptor a `>&` redirection duplicates or closes (`2>&1`, `>&-`), instead of a file it writes.
 */
const DESCRIPTOR_TARGET = /^(?:\d+|-)$/u;

/**
 * The file a redirection may write without writing anything.
 */
const NULL_DEVICE = '/dev/null';

/**
 * The Node options that load or run code of their own before the bin, so a command with one does not only run the bin.
 */
const CODE_LOADING_OPTIONS = ['--env-file', '--env-file-if-exists', '--eval', '--experimental-loader', '--import', '--loader', '--print', '--require'];

/**
 * Whether no word starts with one of the given prefixes.
 */
const withoutPrefixes = (words: readonly string[], prefixes: readonly string[]) => {
  return !Array.some(words, (word) => {
    return Array.some(prefixes, (prefix) => {
      return pipe(word, String.startsWith(prefix));
    });
  });
};

/**
 * Whether a command, as its program and arguments, only reads: a program of {@link READING_PROGRAMS}, a reading git
 * subcommand that writes no `--output` file, `find` without a primary that runs or writes, or `rg` without a `--pre`
 * command.
 */
const argvReadsOnly = (program: string, args: readonly string[]) => {
  return Match.value(programName(program)).pipe(
    Match.when('git', () => {
      return (
        Option.exists(gitInvocation(args).subcommand, (subcommand) => {
          return Array.contains(READING_GIT_SUBCOMMANDS, subcommand);
        }) && withoutPrefixes(args, ['--output'])
      );
    }),
    Match.when('find', () => {
      return withoutPrefixes(args, WRITING_FIND_PRIMARIES);
    }),
    Match.when('rg', () => {
      return withoutPrefixes(args, ['--pre']);
    }),
    Match.orElse((name) => {
      return Array.contains(READING_PROGRAMS, name);
    }),
  );
};

/**
 * Whether a command the line would run only reads; a pipe reads only when each of its commands does.
 */
const commandReadsOnly = (command: ChildProcess.Command): boolean => {
  if (ChildProcess.isPipedCommand(command)) {
    return commandReadsOnly(command.left) && commandReadsOnly(command.right);
  }

  const words = commandArgv(command);

  return Option.exists(Array.head(words), (program) => {
    return argvReadsOnly(program, Array.drop(words, 1));
  });
};

/**
 * Whether a file redirection is a `>&` that duplicates or closes a file descriptor instead of writing a file.
 */
const duplicatesDescriptor = ({ redirection, target }: FileRedirection) => {
  return redirection.operator === '>&' && DESCRIPTOR_TARGET.test(target);
};

/**
 * Whether a file redirection opens its target for writing: any operator but a reading one, and a `>&` onto anything but
 * a file descriptor.
 */
const opensForWriting = (redirection: FileRedirection) => {
  return !Array.contains(READING_OPERATORS, redirection.redirection.operator) && !duplicatesDescriptor(redirection);
};

/**
 * Whether a file redirection writes a file: one that opens its target for writing, unless the target is
 * {@link NULL_DEVICE}.
 */
const writesFile = (redirection: FileRedirection) => {
  return opensForWriting(redirection) && !Option.contains(redirection.path, NULL_DEVICE);
};

/**
 * The commands a Bash command line would run from the given folder, when the parser reads all of it and no
 * redirection writes a file other than {@link NULL_DEVICE}: in a compound command (a subshell, a group, a loop), a
 * substitution or a script of `sh -c` too.
 */
const plainInvocations = (command: string, cwd: string) => {
  const result = parse(command);

  const location: Location = {
    cwd,
    environment: {},
  };

  if (Predicate.isTagged(result, 'Partial') || Array.some(fileRedirections(result.script, location), writesFile)) {
    return Option.none();
  }

  return Option.some(invocations(result.script, location));
};

/**
 * Whether a Bash command, run from the given folder, only reads: the parser reads all of it, no redirection writes a
 * file other than {@link NULL_DEVICE} and every command it would run (in a list, a pipe, a compound command, a
 * substitution or behind a wrapper such as `sudo` or `xargs`) is a reading one. Text the parser cannot read completely never counts as read-only.
 */
export const isReadOnlyCommand = (command: string, cwd: string) => {
  return Option.exists(plainInvocations(command, cwd), (found) => {
    if (Array.isReadonlyArrayEmpty(found)) {
      return false;
    }

    return Array.every(found, (invocation) => {
      return commandReadsOnly(invocation.command);
    });
  });
};

/**
 * Whether a word is a Node option that changes how Node runs, not what it runs: a long option, alone or with its
 * value after `=`, other than {@link CODE_LOADING_OPTIONS}.
 */
const isRunningOption = (word: string) => {
  return pipe(word, String.startsWith('--')) && !Array.contains(CODE_LOADING_OPTIONS, Array.headNonEmpty(String.split(word, '=')));
};

/**
 * The words after the bin of a command `node [options] <…>/harness-kit/dist/cli.mjs …`, as a hook entry runs it.
 */
const nodeBinArguments = (words: readonly string[]) => {
  const bin = Array.dropWhile(Array.drop(words, 1), isRunningOption);

  return pipe(Array.head(bin), Option.filter(String.endsWith('harness-kit/dist/cli.mjs')), Option.as(Array.drop(bin, 1)));
};

/**
 * The words of a command that runs harness-kit, after the program: `harness-kit …`, the same behind a package launcher
 * (`npx`, `npm exec`, `pnpm exec`, `pnpm dlx`, `bunx`, `bun x`, `launchedCommand`), or `node [options]
 * <…>/harness-kit/dist/cli.mjs …`, as a hook entry runs it.
 */
const harnessKitArguments = (words: readonly string[]): Option.Option<readonly string[]> => {
  const program = Array.head(words);
  const launched = launchedCommand(words);

  if (Option.exists(program, String.endsWith('harness-kit'))) {
    return Option.some(Array.drop(words, 1));
  }

  if (Option.isSome(launched)) {
    return harnessKitArguments(launched.value);
  }

  if (Option.contains(program, 'node')) {
    return nodeBinArguments(words);
  }

  return Option.none();
};

/**
 * The arguments without a `--config <path>` or `--config=<path>` flag.
 */
const withoutConfigFlag = (words: readonly string[]): readonly string[] => {
  return Option.match(
    Array.findFirstIndex(words, (word) => {
      return word === '--config' || pipe(word, String.startsWith('--config='));
    }),
    {
      onNone: Function.constant(words),
      onSome: (index) => {
        return withoutConfigFlag(Array.appendAll(Array.take(words, index), Array.drop(words, index + (Option.contains(Array.get(words, index), '--config') ? 2 : 1))));
      },
    },
  );
};

/**
 * Whether a command is `harness-kit config check`.
 */
const runsConfigCheck = (command: ChildProcess.Command) => {
  if (ChildProcess.isPipedCommand(command)) {
    return false;
  }

  const words = commandArgv(command);

  return Option.exists(harnessKitArguments(words), (args) => {
    return Array.join(Array.take(withoutConfigFlag(args), 2), ' ') === 'config check';
  });
};

/**
 * Whether a Bash command, run from the given folder, runs `harness-kit config check` alone, which reads the
 * configuration and changes nothing.
 */
export const isConfigCheckCommand = (command: string, cwd: string) => {
  return Option.exists(plainInvocations(command, cwd), (found) => {
    return Predicate.isTupleOf(found, 1) && runsConfigCheck(found[0].command);
  });
};
