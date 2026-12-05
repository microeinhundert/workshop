import { type CommandLineWalk, type Invocation, type Location, programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * What reaches the interpreters of a line that read their code from their input: the text of heredocs, here-strings
 * and echoed arguments, and the files, as absolute paths.
 */
export interface InterpreterInput {
  readonly files: readonly string[];
  readonly text: readonly string[];
}

/**
 * The file operands of a `cat` command's arguments, the files it feeds the next command of a pipeline.
 */
const catOperands = (args: readonly string[]) => {
  return Array.filter(args, (arg) => {
    return arg !== '-' && !pipe(arg, String.startsWith('-'));
  });
};

/**
 * The text of an `echo` or `printf` command's arguments, which a pipe feeds the next command.
 */
export const echoedText = ({ args, command: program }: ChildProcess.StandardCommand) => {
  if (!Array.contains(['echo', 'printf'], programName(program))) {
    return [];
  }

  return Array.filter(args, Predicate.isString);
};

/**
 * The arguments of a command that are text, with the line's variables expanded.
 */
export const stringArguments = (args: readonly unknown[], location: Location) => {
  return Array.filterMap(args, (arg) => {
    if (!Predicate.isString(arg)) {
      return Result.failVoid;
    }

    return Result.succeed(expanded(location, arg));
  });
};

/**
 * The files a command may feed the next command of a pipeline, its operands (`cat x.py`, `head -100 x.py`), each
 * resolved from the folder it runs in; none for `echo` and `printf`, whose arguments are text.
 */
export const operandFiles = ({ args, command: program, options }: ChildProcess.StandardCommand, location: Location) => {
  if (Array.contains(['echo', 'printf'], programName(program))) {
    return [];
  }

  return Array.map(catOperands(stringArguments(args, location)), (file) => {
    return resolvePath(options.cwd ?? location.cwd, file);
  });
};

/**
 * What the commands before an interpreter that reads its code from its input feed it, in a command of the walk: the
 * arguments of the `echo` and `printf` commands and the file operands of the commands that precede it in its pipe.
 */
export const invocationInput = ({ command }: Invocation, location: Location): InterpreterInput => {
  const stages = standardCommands(command);

  const readers = Array.filterMap(stages, (stage, index) => {
    const run = interpreterRun(stage.command, stringArguments(stage.args, location), stage.options.cwd ?? location.cwd);

    if (
      !Option.exists(run, ({ stdin }) => {
        return stdin;
      })
    ) {
      return Result.failVoid;
    }

    return Result.succeed(Array.take(stages, index));
  });

  const before = Array.flatten(readers);

  return {
    files: Array.flatMap(before, (stage) => {
      return operandFiles(stage, location);
    }),
    text: Array.flatMap(before, echoedText),
  };
};

/**
 * How many interpreters that read their code from their input the commands of a walk run.
 */
export const walkedReaders = (walk: CommandLineWalk, location: Location) => {
  return Array.reduce(walk.invocations, 0, (count, { command }) => {
    const readers = Array.filter(standardCommands(command), (stage) => {
      return Option.exists(interpreterRun(stage.command, stringArguments(stage.args, location), stage.options.cwd ?? location.cwd), ({ stdin }) => {
        return stdin;
      });
    });

    return count + readers.length;
  });
};
