import { programName } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';

import { resolvePath } from '#src/features/protection/model/write-resolution.ts';

/**
 * The language interpreters whose script or inline code `self-protection` reads for the files it names: Python, Node,
 * Ruby, Perl, PHP and the TypeScript runners.
 */
const INTERPRETER_PROGRAM = /^(?:python[0-9.]*|pypy[0-9.]*|node(?:js)?|bun|tsx|ts-node|ruby|perl|php|lua)$/u;

/**
 * The options of an interpreter family that matter to where its code is: the ones that give it code (`code`), the ones
 * that take a value that is no script (`value`: a module, a library, a warning filter), those that take only an
 * attached value (`attached`) and the one that runs a module by name (`module`), which no guard can read. Short options
 * are single letters (`-c`, also in a cluster such as `-pe`), long ones are written with their dashes.
 */
interface OptionTable {
  readonly attached: readonly string[];
  readonly code: readonly string[];
  readonly module: readonly string[];
  readonly value: readonly string[];
}

/**
 * Python's options: `-c` gives code, `-m` runs a module, `-X` and `-W` take a value; `-E`, `-I`, `-B`, `-u`, `-O`, `-S`
 * and `-s` take none.
 */
const PYTHON_OPTIONS: OptionTable = {
  attached: [],
  code: ['c'],
  module: ['m'],
  value: ['X', 'W', '--check-hash-based-pycs'],
};

/**
 * The options of Node and the runners that follow it (`bun`, `tsx`, `ts-node`): `-e` and `-p` give code; `-r`, `-C` and
 * the loader options take a module or a value.
 */
const NODE_OPTIONS: OptionTable = {
  attached: [],
  code: ['e', 'p', '--eval', '--print'],
  module: [],
  value: ['r', 'C', 'P', '--require', '--import', '--loader', '--experimental-loader', '--conditions', '--input-type', '--preload', '--title', '--env-file', '--cwd', '--tsconfig', '--project'],
};

/**
 * Ruby's options: `-e` gives code, `-r`, `-I`, `-E` and `-C` take a library, a folder, an encoding or a folder to enter.
 */
const RUBY_OPTIONS: OptionTable = {
  attached: [],
  code: ['e'],
  module: [],
  value: ['r', 'I', 'E', 'C', '--require'],
};

/**
 * Perl's options: `-e` and `-E` give code, `-I`, `-M` and `-m` take a folder or a module, `-i` a suffix attached to it.
 */
const PERL_OPTIONS: OptionTable = {
  attached: ['i'],
  code: ['e', 'E'],
  module: [],
  value: ['I', 'M', 'm'],
};

/**
 * PHP's options: `-r`, `-R`, `-B` and `-E` give code, `-d`, `-c` and `-z` take a value.
 */
const PHP_OPTIONS: OptionTable = {
  attached: [],
  code: ['r', 'R', 'B', 'E'],
  module: [],
  value: ['d', 'c', 'z'],
};

/**
 * Lua's options: `-e` gives code, `-l` takes a library.
 */
const LUA_OPTIONS: OptionTable = {
  attached: [],
  code: ['e'],
  module: [],
  value: ['l'],
};

/**
 * The option table of an interpreter, by its family.
 */
const optionsOf = (name: string): OptionTable => {
  const families: readonly (readonly [RegExp, OptionTable])[] = [
    [/^(?:python|pypy)/u, PYTHON_OPTIONS],
    [/^ruby$/u, RUBY_OPTIONS],
    [/^perl$/u, PERL_OPTIONS],
    [/^php$/u, PHP_OPTIONS],
    [/^lua$/u, LUA_OPTIONS],
  ];

  return pipe(
    families,
    Array.findFirst(([family]) => {
      return family.test(name);
    }),
    Option.match({
      onNone: Function.constant(NODE_OPTIONS),
      onSome: ([, table]) => {
        return table;
      },
    }),
  );
};

/**
 * What an interpreter a command runs would execute that the line holds or names: the program, the inline code its
 * arguments hold (all of them, when any argument is an option that gives code), the files it may run as absolute paths (the
 * operand; every argument that is no option when an option the table does not know comes first, or after `bun run` and
 * `tsx watch`), and whether it
 * reads its code from its input (no script, or `-`), which a heredoc or a pipe feeds. A module run (`python3 -m`) has
 * none of them: its code cannot be read.
 */
export interface InterpreterRun {
  readonly inline: Option.Option<string>;
  readonly program: string;
  readonly scripts: readonly string[];
  readonly stdin: boolean;
}

/**
 * The files that are the standard input of the interpreter.
 */
const INPUT_FILES = ['/dev/stdin', '/dev/fd/0', '/proc/self/fd/0'];

/**
 * Whether an argument is a file that is the input of the interpreter (`/dev/stdin`, `/dev/fd/0`).
 */
export const isInputFile = (arg: string) => {
  return Array.contains(INPUT_FILES, arg);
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
  readonly module: boolean;
  readonly takesNext: boolean;
  readonly unknown: boolean;
}

/**
 * An option the table does not know, a flag.
 */
const FLAG: OptionStep = {
  code: false,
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
  const known = code || Array.contains(table.value, name);
  const attached = pipe(arg, String.includes('='));

  return {
    code,
    module: false,
    takesNext: known && !attached,
    unknown: !known && !attached,
  };
};

/**
 * What a short option or a cluster (`-c`, `-pe`, `-Xutf8`) does: its first letter the table knows decides, and its value
 * is the next argument unless letters follow it in the cluster.
 */
const shortStep = (table: OptionTable, arg: string): OptionStep => {
  const letters = pipe(arg, String.slice(1), String.split(''));

  return pipe(
    letters,
    Array.findFirstWithIndex((letter) => {
      return Array.some([table.code, table.value, table.module, table.attached], (letterSet) => {
        return Array.contains(letterSet, letter);
      });
    }),
    Option.match({
      onNone: Function.constant(FLAG),
      onSome: ([letter, index]) => {
        return {
          code: Array.contains(table.code, letter),
          module: Array.contains(table.module, letter),
          takesNext: index === letters.length - 1 && !Array.contains(table.attached, letter),
          unknown: false,
        };
      },
    }),
  );
};

/**
 * Arguments that end at the given script operand, or at none.
 */
const endingAt = (operand: Option.Option<string>): ReadArguments => {
  return {
    code: false,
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
      return endingAt(Array.head(rest));
    }),
    Match.when(isInputOperand, () => {
      return endingAt(Option.none());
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
 * What the given command of a line runs, if it is a language interpreter: its code as the line holds it, from the
 * folder it runs in.
 */
export const interpreterRun = (program: string, args: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  const name = programName(program);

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

  const subcommand = Option.exists(read.operand, (operand) => {
    return Array.some(SCRIPT_SUBCOMMANDS, ([runner, word]) => {
      return runner === name && word === operand;
    });
  });

  const candidates = read.unknown || subcommand ? plainArguments(args) : Option.toArray(read.operand);

  return Option.some({
    inline: code ? Option.some(Array.join(args, ' ')) : Option.none(),
    program: name,
    scripts: read.code
      ? []
      : Array.map(candidates, (file) => {
          return resolvePath(folder, file);
        }),
    stdin: !(code || read.module) && (Option.isNone(read.operand) || read.unknown),
  });
};
