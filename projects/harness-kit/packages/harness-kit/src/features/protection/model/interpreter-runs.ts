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
  value: ['r', 'C', '--require', '--import', '--loader', '--experimental-loader', '--conditions', '--input-type', '--preload'],
};

/**
 * Ruby's options: `-e` gives code, `-r` and `-I` take a library or a folder.
 */
const RUBY_OPTIONS: OptionTable = {
  attached: [],
  code: ['e'],
  module: [],
  value: ['r', 'I', '--require'],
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
 * PHP's options: `-r` gives code, `-d`, `-c` and `-z` take a value.
 */
const PHP_OPTIONS: OptionTable = {
  attached: [],
  code: ['r'],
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
 * arguments hold (all of them, when an option gives code), the script file it runs as an absolute path, and whether it
 * reads its code from its input (no script, or `-`), which a heredoc or a pipe feeds. A module run (`python3 -m`) has
 * none of them: its code cannot be read.
 */
export interface InterpreterRun {
  readonly inline: Option.Option<string>;
  readonly program: string;
  readonly script: Option.Option<string>;
  readonly stdin: boolean;
}

/**
 * What the arguments of an interpreter hold, by its option table: whether an option gave code, whether it runs a module,
 * and the script operand, the first argument that is no option nor an option's value; none for `-`, the input.
 */
interface ReadArguments {
  readonly code: boolean;
  readonly module: boolean;
  readonly operand: Option.Option<string>;
}

/**
 * What one option does to the arguments after it: whether it gives code, runs a module, and whether the next argument
 * is its value.
 */
interface OptionStep {
  readonly code: boolean;
  readonly module: boolean;
  readonly takesNext: boolean;
}

/**
 * An option the table does not know, a flag.
 */
const FLAG: OptionStep = {
  code: false,
  module: false,
  takesNext: false,
};

/**
 * What a long option (`--eval`, `--import=x`) does: its value is the next argument unless it is written with `=`.
 */
const longStep = (table: OptionTable, arg: string): OptionStep => {
  const name = pipe(arg, String.split('='), Array.headNonEmpty);
  const code = Array.contains(table.code, name);

  return {
    code,
    module: false,
    takesNext: (code || Array.contains(table.value, name)) && !pipe(arg, String.includes('=')),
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
    Match.when('-', () => {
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
 * What the given command of a line runs, if it is a language interpreter: its code as the line holds it, from the
 * folder it runs in.
 */
export const interpreterRun = (program: string, args: readonly string[], folder: string): Option.Option<InterpreterRun> => {
  const name = programName(program);

  if (!INTERPRETER_PROGRAM.test(name)) {
    return Option.none();
  }

  const read = readArguments(optionsOf(name), args);

  const script = pipe(
    read.operand,
    Option.filter(() => {
      return !read.code;
    }),
    Option.filter((arg) => {
      return !(name === 'bun' && arg === 'run');
    }),
  );

  return Option.some({
    inline: read.code ? Option.some(Array.join(args, ' ')) : Option.none(),
    program: name,
    script: Option.map(script, (file) => {
      return resolvePath(folder, file);
    }),
    stdin: !(read.code || read.module) && Option.isNone(read.operand),
  });
};
