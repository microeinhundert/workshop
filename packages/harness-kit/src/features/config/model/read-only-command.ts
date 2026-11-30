import { type AnyRedirection, type DoubleQuotedPart, invocations, parse, type Redirection, type Script, type SimpleCommand, type Word, type WordPart } from '@studio/shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { ChildProcess } from 'effect/process';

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
 * The git global options that take the next word as their value.
 */
const GIT_VALUE_OPTIONS = ['-C', '-c'];

/**
 * The `find` primaries that run commands or write files.
 */
const WRITING_FIND_PRIMARIES = ['-delete', '-exec', '-execdir', '-fls', '-fprint', '-fprint0', '-fprintf', '-ok', '-okdir'];

/**
 * The redirection operators that write a file.
 */
const WRITING_OPERATORS = ['>', '>>', '>|', '<>', '&>', '&>>'];

/**
 * A file descriptor a `>&` redirection duplicates or closes (`2>&1`, `>&-`), instead of a file it writes.
 */
const DESCRIPTOR_TARGET = /^(?:\d+|-)$/u;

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
 * The subcommand of git's arguments, after its global options.
 */
const gitSubcommand = (args: readonly string[]): Option.Option<string> => {
  return Option.flatMap(Array.head(args), (first) => {
    if (Array.contains(GIT_VALUE_OPTIONS, first)) {
      return gitSubcommand(Array.drop(args, 2));
    }

    if (pipe(first, String.startsWith('-'))) {
      return gitSubcommand(Array.drop(args, 1));
    }

    return Option.some(first);
  });
};

/**
 * The name of a program, without the folder it is named in.
 */
const programName = (program: string) => {
  return pipe(program, String.split('/'), Array.lastNonEmpty);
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
        Option.exists(gitSubcommand(args), (subcommand) => {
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
 * The words of a command as text; a redacted word, which only code builds, counts as no word.
 */
const textWords = (command: ChildProcess.StandardCommand) => {
  return Array.filter([command.command, ...command.args], Predicate.isString);
};

/**
 * Whether a command the line would run only reads; a pipe reads only when each of its commands does.
 */
const commandReadsOnly = (command: ChildProcess.Command): boolean => {
  if (ChildProcess.isPipedCommand(command)) {
    return commandReadsOnly(command.left) && commandReadsOnly(command.right);
  }

  const words = textWords(command);

  return Option.exists(Array.head(words), (program) => {
    return argvReadsOnly(program, Array.drop(words, 1));
  });
};

/**
 * The scripts a word part runs: those of its command and process substitutions, also inside double quotes.
 */
const partScripts = (part: DoubleQuotedPart | WordPart): readonly Script[] => {
  if (Predicate.isTagged(part, 'CommandSubstitution') || Predicate.isTagged(part, 'ProcessSubstitution')) {
    return [part.script];
  }

  if (Predicate.isTagged(part, 'DoubleQuoted')) {
    return Array.flatMap(part.parts, partScripts);
  }

  return [];
};

/**
 * The plain text of a word made of literal text only.
 */
const literalText = (word: Word) => {
  return pipe(
    word.parts,
    Array.map((part) => {
      if (Predicate.isTagged(part, 'Literal')) {
        return part.text;
      }

      return '\u0000';
    }),
    Array.join(''),
  );
};

/**
 * Whether a `>&` redirection writes a file rather than duplicating or closing a file descriptor.
 */
const duplicatesOntoFile = (redirection: Redirection) => {
  return redirection.operator === '>&' && !DESCRIPTOR_TARGET.test(literalText(redirection.target));
};

/**
 * Whether a redirection writes a file: an operator that opens one for writing, or `>&` onto anything but a file
 * descriptor.
 */
const writesFile = (redirection: AnyRedirection) => {
  if (!Predicate.isTagged(redirection, 'Redirection')) {
    return false;
  }

  return Array.contains(WRITING_OPERATORS, redirection.operator) || duplicatesOntoFile(redirection);
};

/**
 * The words of a simple command whose substitutions run scripts: its assignments, words and redirection targets.
 */
const commandWords = (command: SimpleCommand): readonly Word[] => {
  return [
    ...Array.map(command.assignments, (assignment) => {
      return assignment.value;
    }),
    ...command.words,
    ...Array.flatMap(command.redirections, (redirection) => {
      if (Predicate.isTagged(redirection, 'Redirection')) {
        return [redirection.target];
      }

      return [];
    }),
  ];
};

/**
 * Whether a script writes no file through a redirection, in its substitutions too. A compound command (a subshell, a
 * group, a loop, a function) counts as writing, since only plain commands are judged.
 */
const writesNothing = (script: Script): boolean => {
  const commands = Array.flatMap(script.statements, (statement) => {
    return Array.flatMap(statement.body.pipelines, (pipeline) => {
      return pipeline.commands;
    });
  });

  return Array.every(commands, (command) => {
    if (!Predicate.isTagged(command, 'SimpleCommand') || Array.some(command.redirections, writesFile)) {
      return false;
    }

    return Array.every(
      Array.flatMap(commandWords(command), (word) => {
        return Array.flatMap(word.parts, partScripts);
      }),
      writesNothing,
    );
  });
};

/**
 * The commands a Bash command line would run from the given folder, when the parser reads all of it and no
 * redirection writes a file.
 */
const plainInvocations = (command: string, cwd: string) => {
  const result = parse(command);

  if (Predicate.isTagged(result, 'Partial') || !writesNothing(result.script)) {
    return Option.none();
  }

  return Option.some(
    invocations(result.script, {
      cwd,
      environment: {},
    }),
  );
};

/**
 * Whether a Bash command, run from the given folder, only reads: the parser reads all of it, no redirection writes a
 * file and every command it would run (in a list, a pipe, a substitution or behind a wrapper such as `sudo` or
 * `xargs`) is a reading one. Text the parser cannot read completely never counts as read-only.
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
 * The words of a command that runs harness-kit, after the program: `harness-kit …`, `npx [flags] harness-kit …`, or
 * `node <…>/harness-kit/dist/cli.mjs …`.
 */
const harnessKitArguments = (words: readonly string[]): Option.Option<readonly string[]> => {
  const program = Array.head(words);

  if (Option.exists(program, String.endsWith('harness-kit'))) {
    return Option.some(Array.drop(words, 1));
  }

  if (Option.contains(program, 'npx')) {
    return harnessKitArguments(Array.dropWhile(Array.drop(words, 1), String.startsWith('-')));
  }

  if (Option.contains(program, 'node') && Option.exists(Array.get(words, 1), String.endsWith('harness-kit/dist/cli.mjs'))) {
    return Option.some(Array.drop(words, 2));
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

  const words = textWords(command);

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
