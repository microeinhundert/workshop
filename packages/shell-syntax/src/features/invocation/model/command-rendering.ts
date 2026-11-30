import { Array, Function, Match, pipe, Result, String } from 'effect';
import { ChildProcess, CommandLine } from 'effect/process';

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
 * The operator a pipe is written with: `|&` when it pipes standard error too.
 */
const pipeOperator = (command: ChildProcess.PipedCommand) => {
  return Match.value(command.options.from).pipe(Match.when('all', Function.constant(' |& ')), Match.orElse(Function.constant(' | ')));
};

/**
 * A command as a POSIX shell command line that runs it, quoted with `CommandLine.join`; a word holding a NUL character
 * cannot be written and fails.
 */
export const requireCommandLine = (command: ChildProcess.Command): Result.Result<string, CommandLine.CommandLineError> => {
  if (ChildProcess.isStandardCommand(command)) {
    return CommandLine.join([command.command, ...command.args]);
  }

  return Result.map(Result.all([requireCommandLine(command.left), requireCommandLine(command.right)]), Array.join(pipeOperator(command)));
};

/**
 * A command as text for a message, quoted with `CommandLine.display`, which never fails: redacted words read
 * `<redacted>` and control characters are escaped.
 */
export const displayCommand = (command: ChildProcess.Command): string => {
  if (ChildProcess.isStandardCommand(command)) {
    return CommandLine.display([command.command, ...command.args]);
  }

  return pipe(displayCommand(command.left), String.concat(pipeOperator(command)), String.concat(displayCommand(command.right)));
};
