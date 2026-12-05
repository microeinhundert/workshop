import { type CommandLineWalk, type Invocation, type Location, programName, type Span } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Option, pipe, Predicate, Result, String } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { resolvePath, type Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * What reaches the interpreters of a line that read their code from their input: the text of heredocs, here-strings
 * and echoed arguments, and the files, as absolute paths, and the files the guards cannot name as absolute paths
 * (`unresolved`), which they ask the user about.
 */
export interface InterpreterInput {
  readonly files: readonly string[];
  readonly text: readonly string[];
  readonly unresolved: readonly Unresolved[];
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
 * What makes a text name more than one file, or a file the guards cannot tell: a variable, a pattern (`*`, `?`, `[…]`), a
 * brace group or a home folder of a user (`~name`) the shell expands.
 */
const EXPANDED_TEXT = /[$*?[{]|^~/u;

/**
 * Why a file that feeds an interpreter cannot be read: the shell expands its name.
 */
const UNNAMED_FILE = 'a file that feeds an interpreter reading its code from its input, named by an expansion or a pattern the shell resolves, so harness-kit cannot read what the interpreter would run';

/**
 * The given text as something the guards cannot resolve, when the shell expands it; none otherwise.
 */
export const unresolvedFile = (text: string): readonly Unresolved[] => {
  if (!EXPANDED_TEXT.test(text)) {
    return [];
  }

  return [
    {
      text,
      why: UNNAMED_FILE,
    },
  ];
};

/**
 * The operands of a command that name files the shell expands (`unresolvedFile`), which the command may feed the next
 * command of a pipeline; none for `echo` and `printf`.
 */
export const unresolvedOperands = ({ args, command: program }: ChildProcess.StandardCommand, location: Location) => {
  if (Array.contains(['echo', 'printf'], programName(program))) {
    return [];
  }

  return Array.flatMap(catOperands(stringArguments(args, location)), unresolvedFile);
};

/**
 * Whether a command runs an interpreter that reads its code from its input: its own arguments are argv, no input.
 */
export const isReaderStage = (stage: ChildProcess.StandardCommand, location: Location) => {
  return Option.exists(interpreterRun(stage.command, stringArguments(stage.args, location), stage.options.cwd ?? location.cwd), ({ stdin }) => {
    return stdin;
  });
};

/**
 * The stages of a command that run an interpreter reading its code from its input.
 */
const readerStages = (command: ChildProcess.Command, location: Location) => {
  return Array.filter(standardCommands(command), (stage) => {
    return isReaderStage(stage, location);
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
    unresolved: Array.flatMap(before, (stage) => {
      return unresolvedOperands(stage, location);
    }),
  };
};

/**
 * How many interpreters that read their code from their input the commands of a walk run.
 */
export const walkedReaders = (walk: CommandLineWalk, location: Location) => {
  return Array.reduce(walk.invocations, 0, (count, { command }) => {
    return count + readerStages(command, location).length;
  });
};

/**
 * The segments of the commands of a walk that run an interpreter reading its code from their input.
 */
export const readerSegments = (walk: CommandLineWalk, location: Location): readonly Span[] => {
  return Array.filterMap(walk.invocations, ({ command, segment }) => {
    if (!Array.isReadonlyArrayNonEmpty(readerStages(command, location))) {
      return Result.failVoid;
    }

    return Result.succeed(segment);
  });
};
