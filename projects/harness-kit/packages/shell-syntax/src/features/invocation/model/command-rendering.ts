import { Array, Function, Match, Option, pipe, Predicate, Record, Result, String } from 'effect';
import { ChildProcess, CommandLine } from 'effect/process';

/**
 * A variable name a shell can assign in a `NAME=value` prefix.
 */
const VARIABLE_NAME = /^[A-Za-z_]\w*$/u;

/**
 * A file descriptor a pipe reads from: `fd3`.
 */
const DESCRIPTOR = /^fd(\d+)$/u;

/**
 * The commands of a command, left to right: the command itself, or each command of a pipe.
 */
export const standardCommands = (command: ChildProcess.Command): readonly ChildProcess.StandardCommand[] => {
  if (ChildProcess.isStandardCommand(command)) {
    return [command];
  }

  return [...standardCommands(command.left), ...standardCommands(command.right)];
};

/**
 * The failure to write a command as a command line, with the reason `CommandLine` gives syntax it cannot write.
 */
const unsupportedSyntax = (message: string) => {
  return new CommandLine.CommandLineError({
    message,
    reason: 'UnsupportedSyntax',
  });
};

/**
 * The text that sends a pipe's source to the pipe: `|` for standard output, `|&` for both outputs, and for standard
 * error or another descriptor a redirection of it onto the pipe, with standard output dropped.
 */
const pipeSource = (from: ChildProcess.PipeOptions['from']): string => {
  return Match.value(from ?? 'stdout').pipe(
    Match.when('stdout', Function.constant(' | ')),
    Match.when('all', Function.constant(' |& ')),
    Match.when('stderr', Function.constant(' 2>&1 >/dev/null | ')),
    Match.orElse((descriptor) => {
      return pipe(descriptor, String.replace(DESCRIPTOR, ' $1>&1 >/dev/null | '));
    }),
  );
};

/**
 * The text that joins the two sides of a pipe; a pipe into a descriptor other than standard input cannot be written.
 */
const requirePipeText = ({ options }: ChildProcess.PipedCommand): Result.Result<string, CommandLine.CommandLineError> => {
  if (Predicate.isNotUndefined(options.to) && options.to !== 'stdin') {
    return Result.fail(unsupportedSyntax(`A pipe into ${options.to} cannot be written as a command line.`));
  }

  return Result.succeed(pipeSource(options.from));
};

/**
 * A `NAME=value` word of a command's environment, its value quoted; a name a shell cannot assign fails.
 */
const requireAssignment = (name: string, value: CommandLine.Word): Result.Result<string, CommandLine.CommandLineError> => {
  if (!VARIABLE_NAME.test(name)) {
    return Result.fail(unsupportedSyntax(`The environment variable ${name} cannot be written as an assignment.`));
  }

  return Result.map(CommandLine.quote(value), (quoted) => {
    return String.concat(name, String.concat('=', quoted));
  });
};

/**
 * The words before a command that give it its environment: `env -i` when it replaces the inherited environment, then
 * its `NAME=value` assignments.
 */
const requireEnvironmentPrefix = ({ env, extendEnv }: ChildProcess.CommandOptions) => {
  const replaces = Predicate.isNotUndefined(env) && extendEnv !== true;

  const assignments = Array.flatMap(Record.toEntries(env ?? {}), ([name, value]) => {
    if (Predicate.isUndefined(value)) {
      return [];
    }

    return [requireAssignment(name, value)];
  });

  return Result.map(Result.all(assignments), (words) => {
    return Array.join([...(replaces ? ['env', '-i'] : []), ...words], ' ');
  });
};

/**
 * A command line with a folder: `(cd dir && line)`, in a subshell so that the folder ends with it.
 */
const requireInFolder = (line: string, cwd: Option.Option<string>) => {
  return Option.match(cwd, {
    onNone: () => {
      return Result.succeed(line);
    },
    onSome: (folder) => {
      return Result.map(CommandLine.quote(folder), (quoted) => {
        return `(cd ${quoted} && ${line})`;
      });
    },
  });
};

/**
 * A command as the command line that runs it: its environment prefix, its words, and its folder.
 */
const requireStandardLine = (command: ChildProcess.StandardCommand) => {
  return pipe(
    Result.all({
      prefix: requireEnvironmentPrefix(command.options),
      words: CommandLine.join([command.command, ...command.args]),
    }),
    Result.map(({ prefix, words }) => {
      return Array.join(Array.filter([prefix, words], String.isNonEmpty), ' ');
    }),
    Result.flatMap((line) => {
      return requireInFolder(line, Option.fromNullishOr(command.options.cwd));
    }),
  );
};

/**
 * A command as a POSIX shell command line that runs it, quoted with `CommandLine.join`: each command with its
 * `NAME=value` environment (after `env -i` when it replaces the inherited one) and, in a subshell, `cd` to its folder;
 * a pipe of standard error or another descriptor redirects it onto the pipe. A word holding a NUL character, a
 * variable name no shell can assign and a pipe into a descriptor other than standard input cannot be written and fail.
 */
export const requireCommandLine = (command: ChildProcess.Command): Result.Result<string, CommandLine.CommandLineError> => {
  if (ChildProcess.isStandardCommand(command)) {
    return requireStandardLine(command);
  }

  return Result.map(Result.all([requireCommandLine(command.left), requirePipeText(command), requireCommandLine(command.right)]), Array.join(''));
};

/**
 * A command's words as text for a message, quoted with `CommandLine.display`, which never fails: redacted words read
 * `<redacted>` and control characters are escaped. It shows what runs, not where: the folder and the environment are
 * left out. A pipe reads as `requireCommandLine` writes it; a pipe into a descriptor other than standard input reads
 * `|>fdN`.
 */
export const displayCommand = (command: ChildProcess.Command): string => {
  if (ChildProcess.isStandardCommand(command)) {
    return CommandLine.display([command.command, ...command.args]);
  }

  const operator = Result.getOrElse(requirePipeText(command), () => {
    return String.concat(' |>', String.concat(command.options.to ?? '', ' '));
  });

  return pipe(displayCommand(command.left), String.concat(operator), String.concat(displayCommand(command.right)));
};
