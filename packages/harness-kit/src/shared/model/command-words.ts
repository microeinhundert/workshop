import { Array, pipe, Predicate, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The name of a program, without the folder it is named in: `bash` for `/bin/bash`.
 */
export const programName = (program: string) => {
  return pipe(program, String.split('/'), Array.lastNonEmpty);
};

/**
 * The words of a command as text, the program first; a redacted word, which only code builds, counts as no word.
 */
export const commandArgv = (command: ChildProcess.StandardCommand) => {
  return Array.filter([command.command, ...command.args], Predicate.isString);
};

/**
 * The commands a parsed command runs, a pipe's commands one by one, in their order.
 */
export const standardCommands = (command: ChildProcess.Command): readonly ChildProcess.StandardCommand[] => {
  if (ChildProcess.isPipedCommand(command)) {
    return [...standardCommands(command.left), ...standardCommands(command.right)];
  }

  return [command];
};
