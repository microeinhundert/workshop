import { Array, Function, HashMap, HashSet, Number, Option, pipe, Record, String, Tuple } from 'effect';

import {
  CONFIGURED_DUALS as CONFIGURED_NAMES,
  FIRST_ARGUMENTS as FIRST_ARGUMENT_NAMES,
  FUNCTION_ARGUMENTS as FUNCTION_ARGUMENT_NAMES,
  NUMBER_ARGUMENTS as NUMBER_ARGUMENT_NAMES,
  STRING_ARGUMENTS as STRING_ARGUMENT_NAMES,
  DUAL_THRESHOLDS as THRESHOLD_NAMES,
  UNARY_NAMES,
} from './effect-helper-names.ts';

/**
 * The names a list of helpers spells out, separated by white space.
 */
const names = (list: string): readonly string[] => {
  return pipe(list, String.split(/\s+/u), Array.filter(String.isNonEmpty));
};

/**
 * The number a key of a table stands for.
 */
const numberOf = (key: string): number => {
  return pipe(Number.parse(key), Option.getOrElse(Function.constant(0)));
};

/**
 * The `Module.helper` names of a list, by module.
 */
const qualified = (byModule: { readonly [key: string]: string }): readonly string[] => {
  return pipe(
    Record.toEntries(byModule),
    Array.flatMap(([module, list]) => {
      return Array.map(names(list), (name) => {
        return `${module}.${name}`;
      });
    }),
  );
};

/**
 * The `Module.helper` names of a table keyed by module and by number, each with its number.
 */
const numbered = (table: {
  readonly [key: string]: {
    readonly [key: string]: string;
  };
}): HashMap.HashMap<string, number> => {
  return pipe(
    Record.toEntries(table),
    Array.flatMap(([module, byNumber]) => {
      return Array.flatMap(Record.toEntries(byNumber), ([key, list]) => {
        return Array.map(names(list), (name) => {
          return Tuple.make(`${module}.${name}`, numberOf(key));
        });
      });
    }),
    HashMap.fromIterable,
  );
};

/**
 * The fewest arguments that make a call of each dual helper data-first, by `Module.helper`: the widest data-last overload
 * takes fewer, or the `dual` of the helper asks for that many.
 */
export const DUAL_THRESHOLDS: HashMap.HashMap<string, number> = numbered(THRESHOLD_NAMES);

/**
 * The index of the argument that is a function when a call of the helper is data-first (`typeof args[N] === "function"`),
 * by `Module.helper`.
 */
export const FUNCTION_ARGUMENTS: HashMap.HashMap<string, number> = numbered(FUNCTION_ARGUMENT_NAMES);

/**
 * The index of the argument that is a number when a call of the helper is data-first, by `Module.helper`.
 */
export const NUMBER_ARGUMENTS: HashMap.HashMap<string, number> = numbered(NUMBER_ARGUMENT_NAMES);

/**
 * The index of the argument that is a string, a template literal or an array when a call of the helper is data-first, by
 * `Module.helper`.
 */
export const STRING_ARGUMENTS: HashMap.HashMap<string, number> = numbered(STRING_ARGUMENT_NAMES);

/**
 * The helpers a call with a `pipe` as its first argument is data-first for, by `Module.helper`: the first argument of
 * their data-last form is never a `pipe`.
 */
export const FIRST_ARGUMENTS: HashSet.HashSet<string> = HashSet.fromIterable(qualified(FIRST_ARGUMENT_NAMES));

/**
 * The unary helpers that are a `pipe` step, by `Module.helper`.
 */
export const UNARY_STEPS: HashSet.HashSet<string> = HashSet.fromIterable(qualified(UNARY_NAMES));

/**
 * The helpers that take their configuration first and return a `dual` that takes its data first or last, by
 * `Module.helper`.
 */
export const CONFIGURED_DUALS: HashSet.HashSet<string> = HashSet.fromIterable(qualified(CONFIGURED_NAMES));
