import { Array, HashMap, HashSet, Number, Option, pipe, Record, String, Tuple } from 'effect';

import { DUAL_NAMES } from './effect-dual-names.ts';
import { UNARY_NAMES } from './effect-unary-names.ts';

/**
 * The Effect modules whose helpers read from a `pipe`: each is a data module or one of the data-carrying modules whose calls
 * a pipe lists step by step. `DUAL_ARITIES` and `UNARY_STEPS` list the helpers of these modules only.
 */
export const HELPER_MODULES: HashSet.HashSet<string> = HashSet.make(
  'Array',
  'BigInt',
  'Boolean',
  'Chunk',
  'DateTime',
  'Duration',
  'Effect',
  'Equivalence',
  'HashMap',
  'HashSet',
  'Iterable',
  'Number',
  'Option',
  'Order',
  'Predicate',
  'Record',
  'Result',
  'Stream',
  'String',
  'Struct',
  'Tuple',
);

/**
 * The names a list of helpers spells out, separated by white space.
 */
const names = (list: string): readonly string[] => {
  return pipe(list, String.split(/\s+/u), Array.filter(String.isNonEmpty));
};

/**
 * The number of required arguments a dual helper's data-first call passes, read from the key of its list.
 */
const arityOf = (key: string): number => {
  return pipe(
    Number.parse(key),
    Option.getOrElse(() => {
      return 0;
    }),
  );
};

/**
 * The `Module.helper` names of a module's list, each with the arguments of its data-first call.
 */
const dualsOf = (module: string, byArity: Record.ReadonlyRecord<string, string>): readonly (readonly [string, number])[] => {
  return pipe(
    Record.toEntries(byArity),
    Array.flatMap(([arity, list]) => {
      return Array.map(names(list), (name) => {
        return Tuple.make(`${module}.${name}`, arityOf(arity));
      });
    }),
  );
};

/**
 * The number of required arguments of the data-first call of each dual helper, by `Module.helper`.
 */
export const DUAL_ARITIES: HashMap.HashMap<string, number> = pipe(
  Record.toEntries(DUAL_NAMES),
  Array.flatMap(([module, byArity]) => {
    return dualsOf(module, byArity);
  }),
  HashMap.fromIterable,
);

/**
 * The unary helpers that are a `pipe` step, by `Module.helper`.
 */
export const UNARY_STEPS: HashSet.HashSet<string> = pipe(
  Record.toEntries(UNARY_NAMES),
  Array.flatMap(([module, list]) => {
    return Array.map(names(list), (name) => {
      return `${module}.${name}`;
    });
  }),
  HashSet.fromIterable,
);
