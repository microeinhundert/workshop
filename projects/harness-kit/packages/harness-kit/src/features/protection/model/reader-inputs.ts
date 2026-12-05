import { type CommandLineWalk, type Invocation, type Location, programName, type Span } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, Predicate, Result } from 'effect';
import type { ChildProcess } from 'effect/process';

import { expanded } from '#src/features/protection/model/expanded-text.ts';
import { isSupplied } from '#src/features/protection/model/fed-runs.ts';
import { fedRun, interpreterRun } from '#src/features/protection/model/interpreter-runs.ts';
import { echoedText, type InterpreterInput, operandFiles, stringArguments, unresolvedFile, unresolvedOperands } from '#src/features/protection/model/piped-input.ts';
import { resolvePath, type Unresolved } from '#src/features/protection/model/write-resolution.ts';
import { standardCommands } from '#src/shared/model/command-words.ts';

/**
 * The programs whose output is the text they were given, or lines or files of it, unchanged: the guards read what they are
 * fed (`echo`, `printf`) or name (`cat`, `head x.py`) as what the interpreter after them runs. Any other stage before an
 * interpreter that reads its code from its input may turn that text into other code (`base64 -d`, `tr`, `rev`, `sed`), which
 * no guard can read.
 */
const PASS_THROUGH = ['cat', 'echo', 'printf', 'head', 'tail', 'tac', 'tee', 'sort', 'uniq', 'grep', 'egrep', 'fgrep', 'rg'];

/**
 * Why a stage before an interpreter that reads its code from its input is asked about.
 */
const TRANSFORMS_TEXT = 'a stage before an interpreter that reads its code from its input, which may turn the text it is given into other code, so harness-kit cannot read what the interpreter would run';

/**
 * The inputs put together.
 */
export const mergedInput = (inputs: readonly InterpreterInput[]): InterpreterInput => {
  return {
    files: Array.dedupe(
      Array.flatMap(inputs, ({ files }) => {
        return files;
      }),
    ),
    text: Array.flatMap(inputs, ({ text }) => {
      return text;
    }),
    unresolved: Array.dedupe(
      Array.flatMap(inputs, ({ unresolved }) => {
        return unresolved;
      }),
    ),
  };
};

/**
 * The stages that are no pass-through, as something the guards ask about: they may turn the text they are given into
 * other code.
 */
export const transformedStages = (stages: readonly ChildProcess.StandardCommand[]): readonly Unresolved[] => {
  return Array.filterMap(stages, ({ command: program }) => {
    const name = programName(program);

    if (Array.contains(PASS_THROUGH, name)) {
      return Result.failVoid;
    }

    return Result.succeed({
      text: name,
      why: TRANSFORMS_TEXT,
    });
  });
};

/**
 * What a command of a pipeline runs if it is a language interpreter, one an `xargs` or a `coproc` supplies reading its
 * code from its input.
 */
const stageRun = (stage: ChildProcess.StandardCommand, location: Location, supplied: boolean) => {
  const run = interpreterRun(stage.command, stringArguments(stage.args, location), stage.options.cwd ?? location.cwd);

  if (supplied) {
    return Option.map(run, fedRun);
  }

  return run;
};

/**
 * Whether a command runs an interpreter that reads its code from its input: its own arguments are argv, no input.
 * `supplied` tells that a program supplies it (`xargs`, a `coproc`).
 */
export const isReaderStage = (stage: ChildProcess.StandardCommand, location: Location, supplied = false) => {
  return Option.exists(stageRun(stage, location, supplied), ({ stdin }) => {
    return stdin;
  });
};

/**
 * The stages of a command that run an interpreter reading its code from its input.
 */
const readerStages = ({ command, wrappers }: Invocation, location: Location) => {
  return Array.filter(standardCommands(command), (stage) => {
    return isReaderStage(stage, location, isSupplied(wrappers));
  });
};

/**
 * What the commands before an interpreter that reads its code from its input feed it: the arguments of the `echo` and
 * `printf` commands and the file operands of the commands, and the stages that may turn text into other code.
 */
const stagesInput = (before: readonly ChildProcess.StandardCommand[], location: Location): InterpreterInput => {
  return {
    files: Array.flatMap(before, (stage) => {
      return operandFiles(stage, location);
    }),
    text: Array.flatMap(before, echoedText),
    unresolved: [
      ...Array.flatMap(before, (stage) => {
        return unresolvedOperands(stage, location);
      }),
      ...transformedStages(before),
    ],
  };
};

/**
 * What the commands before each interpreter that reads its code from its input feed it, in a command of the walk: one
 * input per such interpreter, in the order of the command.
 */
export const readerInputs = (invocation: Invocation, location: Location): readonly InterpreterInput[] => {
  const stages = standardCommands(invocation.command);

  return Array.filterMap(stages, (stage, index) => {
    if (!isReaderStage(stage, location, isSupplied(invocation.wrappers))) {
      return Result.failVoid;
    }

    return Result.succeed(stagesInput(Array.take(stages, index), location));
  });
};

/**
 * An option of `xargs` that reads its arguments from a file, with the file attached (`--arg-file=x`, `-ax`).
 */
const ATTACHED_ARG_FILE = /^(?:--arg-file=|-a)(.+)$/u;

/**
 * An option of `xargs` that reads its arguments from the file in the next word (`--arg-file`, `-a`, `-0a`).
 */
const SEPARATE_ARG_FILE = /^(?:--arg-file|-\w*a)$/u;

/**
 * The files an `-a` or `--arg-file` option of `xargs` names, as the words of the wrapper give them.
 */
const argumentFiles = (argv: readonly string[]) => {
  return Array.filterMap(argv, (word, index) => {
    const attached = ATTACHED_ARG_FILE.exec(word)?.[1];

    if (Predicate.isNotUndefined(attached)) {
      return Result.succeed(attached);
    }

    if (!SEPARATE_ARG_FILE.test(word)) {
      return Result.failVoid;
    }

    return Option.match(Array.get(argv, index + 1), {
      onNone: Function.constant(Result.failVoid),
      onSome: Result.succeed,
    });
  });
};

/**
 * The folder a command runs in: the one the walk tracked for its first stage, else the line's.
 */
const folderOf = (command: ChildProcess.Command, location: Location) => {
  return pipe(
    standardCommands(command),
    Array.head,
    Option.flatMapNullishOr(({ options }) => {
      return options.cwd;
    }),
    Option.getOrElse(() => {
      return location.cwd;
    }),
  );
};

/**
 * What an `xargs` of a command supplies its interpreter with beside its input: the files of its `-a` option, each resolved
 * from the folder the command runs in.
 */
const suppliedInput = ({ command, wrappers }: Invocation, location: Location): InterpreterInput => {
  const folder = folderOf(command, location);

  const files = Array.flatMap(wrappers, ({ argv }) => {
    return Array.map(argumentFiles(argv), (file) => {
      return expanded(location, file);
    });
  });

  return {
    files: Array.map(files, (file) => {
      return resolvePath(folder, file);
    }),
    text: [],
    unresolved: Array.flatMap(files, unresolvedFile),
  };
};

/**
 * What the commands before every interpreter that reads its code from its input feed it, in a command of the walk, with
 * the files an `xargs` reads its arguments from.
 */
export const invocationInput = (invocation: Invocation, location: Location): InterpreterInput => {
  const inputs = readerInputs(invocation, location);

  if (Array.isReadonlyArrayEmpty(inputs)) {
    return mergedInput([]);
  }

  return mergedInput([...inputs, suppliedInput(invocation, location)]);
};

/**
 * How many interpreters that read their code from their input the commands of a walk run.
 */
export const walkedReaders = (walk: CommandLineWalk, location: Location) => {
  return Array.reduce(walk.invocations, 0, (count, invocation) => {
    return count + readerStages(invocation, location).length;
  });
};

/**
 * Whether a program supplies an interpreter of a walk that reads its code from its input (`xargs`, a `coproc`).
 */
export const hasSuppliedReader = (walk: CommandLineWalk, location: Location) => {
  return Array.some(walk.invocations, (invocation) => {
    return isSupplied(invocation.wrappers) && Array.isReadonlyArrayNonEmpty(readerStages(invocation, location));
  });
};

/**
 * The segments of the commands of a walk that run an interpreter reading its code from their input.
 */
export const readerSegments = (walk: CommandLineWalk, location: Location): readonly Span[] => {
  return Array.filterMap(walk.invocations, (invocation) => {
    if (!Array.isReadonlyArrayNonEmpty(readerStages(invocation, location))) {
      return Result.failVoid;
    }

    return Result.succeed(invocation.segment);
  });
};
