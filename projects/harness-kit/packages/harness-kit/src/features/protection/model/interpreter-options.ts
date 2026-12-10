// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function, Option, pipe } from 'effect';

/**
 * The options of an interpreter family that matter to where its code is. Short options are single letters (`-c`, also
 * in a cluster such as `-pe`), long ones are written with their dashes.
 */
export interface OptionTable {
  /**
   * The ones that take only an attached value.
   */
  readonly attached: readonly string[];
  /**
   * The ones that give it code.
   */
  readonly code: readonly string[];
  /**
   * The ones that only print information or run tests and read no code from the input (`--version`, `-V`, `--help`,
   * `-h`, `node --test`).
   */
  readonly info: readonly string[];
  /**
   * The one that runs a module by name, which no guard can read.
   */
  readonly module: readonly string[];
  /**
   * The ones that take a value that is no script (a module, a library, a warning filter).
   */
  readonly value: readonly string[];
}

/**
 * Python's options: `-c` gives code, `-m` runs a module, `-X` and `-W` take a value; `-E`, `-I`, `-B`, `-u`, `-O`, `-S`
 * and `-s` take none.
 */
const PYTHON_OPTIONS: OptionTable = {
  attached: [],
  code: ['c'],
  info: ['V', 'h', '--version', '--help'],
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
  info: ['v', 'h', '--version', '--help', '--test'],
  module: [],
  value: ['r', 'C', 'P', '--require', '--import', '--loader', '--experimental-loader', '--conditions', '--input-type', '--preload', '--title', '--env-file', '--cwd', '--tsconfig', '--project'],
};

/**
 * Ruby's options (its `-v` is verbose and runs the script that follows, so it is no information option): `-e` gives
 * code, `-r`, `-I`, `-E` and `-C` take a library, a folder, an encoding or a folder to enter.
 */
const RUBY_OPTIONS: OptionTable = {
  attached: [],
  code: ['e'],
  info: ['h', '--version', '--help'],
  module: [],
  value: ['r', 'I', 'E', 'C', '--require'],
};

/**
 * Perl's options: `-e` and `-E` give code, `-I`, `-M` and `-m` take a folder or a module, `-i` a suffix attached to it.
 */
const PERL_OPTIONS: OptionTable = {
  attached: ['i'],
  code: ['e', 'E'],
  info: ['v', 'V', 'h'],
  module: [],
  value: ['I', 'M', 'm'],
};

/**
 * PHP's options: `-r`, `-R`, `-B` and `-E` give code, `-d`, `-c` and `-z` take a value.
 */
const PHP_OPTIONS: OptionTable = {
  attached: [],
  code: ['r', 'R', 'B', 'E'],
  info: ['v', 'h', 'i', 'm', '--version', '--help', '--info', '--modules', '--ini'],
  module: [],
  value: ['d', 'c', 'z'],
};

/**
 * Lua's options (`-v` prints the version and runs the script that follows, so it is no information option): `-e` gives
 * code, `-l` takes a library.
 */
const LUA_OPTIONS: OptionTable = {
  attached: [],
  code: ['e'],
  info: ['h', '--version', '--help'],
  module: [],
  value: ['l'],
};

/**
 * The option table of an interpreter, by its family.
 */
export const optionsOf = (name: string): OptionTable => {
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
