import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Match, Option, pipe, Predicate, String } from 'effect';

import { optionsOf, type OptionTable } from '#src/features/protection/model/interpreter-options.ts';
import { launchedProgram } from '#src/features/protection/model/launched-program.ts';
import { mergedRun } from '#src/features/protection/model/merged-run.ts';
import { resolvePath } from '#src/features/protection/model/write-resolution.ts';
import { launchedAs } from '#src/shared/model/package-launchers.ts';

/**
 * The language interpreters whose script or inline code `self-protection` reads for the files it names: Python, Node,
 * Ruby, Perl, PHP and the TypeScript runners.
 */
const INTERPRETER_PROGRAM = /^(?:python[0-9.]*|pypy[0-9.]*|node(?:js)?|bun|tsx|ts-node|ruby|perl|php|lua)$/u;

/**
 * What an interpreter a command runs would execute that the line holds or names: the program, the inline code, the
 * files and the input. A module run (`python3 -m`) has none of them: its code cannot be read.
 */
export interface InterpreterRun {
  /**
   * The inline code its arguments hold (all of them, when any argument is an option that gives code).
   */
  readonly inline: Option.Option<string>;
  /**
   * What reaches the input it reads its code from: filled by the line's walk, empty for a run that reads none.
   */
  readonly input: RunInput;
  readonly program: string;
  /**
   * The files it may run as absolute paths (the operand; every argument that is no option when an option the table does
   * not know comes first, or after `bun run` and `tsx watch`).
   */
  readonly scripts: readonly string[];
  /**
   * Whether it reads its code from its input (no script, or `-`), which a heredoc or a pipe feeds, or which a program
   * supplies (`xargs`, a `coproc`; `fedRun`).
   */
  readonly stdin: boolean;
}

/**
 * What reaches the input of one interpreter run: the text of the heredocs, here-strings and echoed arguments joined, and
 * the files as absolute paths.
 */
export interface RunInput {
  readonly files: readonly string[];
  readonly text: string;
}

/**
 * The input of a run that has none.
 */
export const NO_INPUT: RunInput = {
  files: [],
  text: '',
};

/**
 * A run whose code a program supplies as its input (`xargs python3 -c`, `coproc node`), which reads it like a run
 * that reads its code from its input.
 */
export const fedRun = (run: InterpreterRun): InterpreterRun => {
  return {
    ...run,
    stdin: true,
  };
};

/**
 * The absolute paths, normalised, that name an open file descriptor of the interpreter, which may be its input or any file
 * the line opened onto a descriptor (`3< held.py`): `/dev/stdin`, `/dev/fd/<n>`, `/proc/self/fd/<n>`,
 * `/proc/thread-self/fd/<n>` and `/proc/<pid>/fd/<n>`.
 */
const INPUT_FILE = /^\/(?:dev\/(?:stdin|fd\/\d+)|proc\/(?:self|thread-self|\d+)\/fd\/\d+)$/u;

/**
 * Whether an argument is a file that is the input of the interpreter, or a descriptor the line may have opened onto
 * a file (`/dev/stdin`, `/dev/fd/3`), in any spelling of its path (`//dev/stdin`, `/dev/./stdin`).
 */
export const isInputFile = (arg: string) => {
  return pipe(arg, String.startsWith('/')) && INPUT_FILE.test(resolvePath('/', arg));
};

/**
 * Whether an argument names the input of the interpreter as its script: `-`, or a file that is the input.
 */
const isInputOperand = (arg: string) => {
  return arg === '-' || isInputFile(arg);
};

/**
 * What the arguments of an interpreter hold, by its option table: whether an option gave code, whether it runs a module,
 * whether an option the table does not know (written without `=`) comes before the operand, whose value the table cannot
 * skip, and the script operand, the first argument that is no option nor an option's value; none for the input (`-`,
 * `/dev/stdin`, `/dev/fd/0`).
 */
interface ReadArguments {
  readonly code: boolean;
  readonly info: boolean;
  readonly input: boolean;
  readonly module: boolean;
  readonly operand: Option.Option<string>;
  readonly unknown: boolean;
}

/**
 * What one option does to the arguments after it: whether it gives code, runs a module, whether the next argument
 * is its value, and whether the table does not know it (and its value, if any, is not attached with `=`).
 */
interface OptionStep {
  readonly code: boolean;
  readonly info: boolean;
  readonly module: boolean;
  readonly takesNext: boolean;
  readonly unknown: boolean;
}

/**
 * An option the table does not know, a flag.
 */
const FLAG: OptionStep = {
  code: false,
  info: false,
  module: false,
  takesNext: false,
  unknown: true,
};

/**
 * What a long option (`--eval`, `--import=x`) does: its value is the next argument unless it is written with `=`.
 */
const longStep = (table: OptionTable, arg: string): OptionStep => {
  const name = pipe(arg, String.split('='), Array.headNonEmpty);
  const code = Array.contains(table.code, name);
  const info = Array.contains(table.info, name);
  const known = Boolean.some([code, info, Array.contains(table.value, name)]);
  const attached = pipe(arg, String.includes('='));

  return {
    code,
    info,
    module: false,
    takesNext: known && !info && !attached,
    unknown: !known && !attached,
  };
};

/**
 * Whether the table knows a letter of a short option.
 */
const isKnownLetter = (table: OptionTable, letter: string) => {
  return Array.some([table.code, table.info, table.value, table.module, table.attached], (letterSet) => {
    return Array.contains(letterSet, letter);
  });
};

/**
 * What a short option or a cluster (`-c`, `-pe`, `-Xutf8`, `-ve`) does: its first letter the table knows that is no
 * information option decides (an information letter does not end the reading of the cluster, so `-ve` still gives code),
 * and its value is the next argument unless letters follow it in the cluster.
 */
const shortStep = (table: OptionTable, arg: string): OptionStep => {
  const letters = pipe(arg, String.slice(1), String.split(''));

  return pipe(
    letters,
    Array.findFirstWithIndex((letter) => {
      return isKnownLetter(table, letter) && !Array.contains(table.info, letter);
    }),
    Option.orElse(() => {
      return Array.findFirstWithIndex(letters, (letter) => {
        return isKnownLetter(table, letter);
      });
    }),
    Option.match({
      onNone: Function.constant(FLAG),
      onSome: ([letter, index]) => {
        return {
          code: Array.contains(table.code, letter),
          info: Array.some(letters, (other) => {
            return Array.contains(table.info, other);
          }),
          module: Array.contains(table.module, letter),
          takesNext: index === letters.length - 1 && !Array.contains(table.attached, letter) && !Array.contains(table.info, letter),
          unknown: false,
        };
      },
    }),
  );
};

/**
 * Arguments that end at the given script operand, or at none.
 */
const endingAt = (operand: Option.Option<string>, input = false): ReadArguments => {
  return {
    code: false,
    info: false,
    input,
    module: false,
    operand,
    unknown: false,
  };
};

/**
 * What the arguments of an interpreter hold with the given option in front of the arguments after it (`after`).
 */
const afterOption = (step: OptionStep, after: ReadArguments): ReadArguments => {
  if (step.module) {
    return {
      ...endingAt(Option.none()),
      code: step.code,
      module: true,
    };
  }

  return {
    ...after,
    code: step.code || after.code,
    info: step.info || after.info,
    unknown: step.unknown || after.unknown,
  };
};

/**
 * What the arguments of an interpreter hold, read option by option with the values of the options skipped.
 */
const readArguments = (table: OptionTable, args: readonly string[]): ReadArguments => {
  const [arg, ...rest] = args;

  if (Predicate.isUndefined(arg)) {
    return endingAt(Option.none());
  }

  return Match.value(arg).pipe(
    Match.when('--', () => {
      const next = Array.head(rest);

      return endingAt(Option.filter(next, Predicate.not(isInputOperand)), Option.exists(next, isInputOperand));
    }),
    Match.when(isInputOperand, () => {
      return endingAt(Option.none(), true);
    }),
    Match.when(
      (text) => {
        return !pipe(text, String.startsWith('-'));
      },
      (text) => {
        return endingAt(Option.some(text));
      },
    ),
    Match.orElse((option) => {
      const step = pipe(option, String.startsWith('--')) ? longStep(table, option) : shortStep(table, option);

      return afterOption(step, readArguments(table, step.takesNext ? Array.drop(rest, 1) : rest));
    }),
  );
};

/**
 * Whether an argument is an option that gives code (`-e`, `-pe`, `--eval`), wherever it stands: after an option the table
 * does not know, the walk of the arguments cannot tell where the operands begin.
 */
const givesCode = (table: OptionTable, arg: string): boolean => {
  if (arg === '-' || arg === '--' || !pipe(arg, String.startsWith('-'))) {
    return false;
  }

  if (pipe(arg, String.startsWith('--'))) {
    return longStep(table, arg).code;
  }

  return shortStep(table, arg).code;
};

/**
 * Whether an argument is no option: `-`, the input, is none either.
 */
const isPlain = (arg: string) => {
  return !isInputOperand(arg) && !pipe(arg, String.startsWith('-'));
};

/**
 * The arguments that are no options, after `--` all of them, any of which may be the script when the table cannot tell
 * which one is.
 */
const plainArguments = (args: readonly string[]): readonly string[] => {
  const end = Array.findFirstIndex(args, (arg) => {
    return arg === '--';
  });

  return Option.match(end, {
    onNone: () => {
      return Array.filter(args, isPlain);
    },
    onSome: (index) => {
      return [...Array.filter(Array.take(args, index), isPlain), ...Array.drop(args, index + 1)];
    },
  });
};

/**
 * The subcommands that run a script given after them: `bun run x.ts`, `tsx watch x.ts`.
 */
const SCRIPT_SUBCOMMANDS: readonly (readonly [string, string])[] = [
  ['bun', 'run'],
  ['tsx', 'watch'],
];

/**
 * The arguments that may be the script an interpreter runs: the operand, or, when the table cannot tell which argument
 * is the script (an option it does not know, `bun run`, `tsx watch`), every argument that is no option.
 */
const scriptCandidates = (name: string, read: ReadArguments, args: readonly string[]) => {
  const subcommand = Option.exists(read.operand, (operand) => {
    return Array.some(SCRIPT_SUBCOMMANDS, ([runner, word]) => {
      return runner === name && word === operand;
    });
  });

  if (read.unknown || subcommand) {
    return plainArguments(args);
  }

  return Option.toArray(read.operand);
};

/**
 * Whether an interpreter reads its code from its input: it is told to (`-`, a file that is its input, `-- -`), or it has no
 * script operand and no option that only prints information (`--version`, `node --test`), or the options before the
 * operand are ones the table does not know.
 */
const readsOwnInput = (read: ReadArguments) => {
  if (read.input) {
    return true;
  }

  if (read.info) {
    return false;
  }

  return Option.isNone(read.operand) || read.unknown;
};

/**
 * What the given interpreter program (by its name) runs with the given arguments, from the folder it runs in; none for a
 * program that is no language interpreter.
 */
const interpreterOf = (name: string, args: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  if (!INTERPRETER_PROGRAM.test(name)) {
    return Option.none();
  }

  const table = optionsOf(name);
  const read = readArguments(table, args);

  const code =
    read.code ||
    Array.some(args, (arg) => {
      return givesCode(table, arg);
    });

  return Option.some({
    inline: code ? Option.some(Array.join(args, ' ')) : Option.none(),
    input: NO_INPUT,
    program: name,
    scripts: read.code
      ? []
      : Array.map(scriptCandidates(name, read, args), (file) => {
          return resolvePath(folder, file);
        }),
    stdin: !Boolean.some([code, read.module]) && readsOwnInput(read),
  });
};

/**
 * What the given command of a line runs, if it is a language interpreter: its code as the line holds it, from the
 * folder it runs in. Behind a package launcher, the command it runs (`uv run edit.py` runs a file ending in `.py` as
 * Python), from the folder its `--directory` option names; when an option the launcher table does not know comes first, all of the
 * commands it may run that are interpreters, merged (`mergedRun`).
 */
export const interpreterRun = (program: string, args: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  const name = programName(program);
  const launched = launchedAs([name, ...args]);

  if (Option.isSome(launched)) {
    const from = Option.match(launched.value.folder, {
      onNone: Function.constant(folder),
      onSome: (moved) => {
        return resolvePath(folder, moved);
      },
    });

    return mergedRun(
      Array.getSomes(
        Array.map([launched.value.command, ...launched.value.guesses], (words) => {
          const [launcherProgram, launcherArgs] = launchedProgram(words);

          return interpreterRun(launcherProgram, launcherArgs, from);
        }),
      ),
    );
  }

  return interpreterOf(name, args, folder);
};
