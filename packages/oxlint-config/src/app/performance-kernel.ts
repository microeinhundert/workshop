import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The rules a performance kernel turns off, for the files of an override
 * (`{ files, rules: PERFORMANCE_KERNEL_RULES }`). A kernel is a module whose cost is measured and whose Effect or
 * immutable form is measurably too slow: a state machine over typed buffers it fills in place, one code unit or byte at
 * a time, with loops, mutation, mutable types, long functions and branching that no function of `Array` or `String` can
 * match. It lifts the loop, mutation and readonly-type rules, the size and nesting limits of a function, the complexity
 * limit and the rules that ask for `Array` and `String` of Effect. State the measurement, and why the steps stay short,
 * where the override names the files.
 */
export const PERFORMANCE_KERNEL_RULES: NonNullable<OxlintConfig['rules']> = {
  'effecttsgo/prefer-effect-array': 'off',
  'effecttsgo/prefer-effect-string': 'off',
  'eslint/complexity': 'off',
  'eslint/max-depth': 'off',
  'eslint/max-lines-per-function': 'off',
  'eslint/max-nested-callbacks': 'off',
  'eslint/max-params': 'off',
  'eslint/max-statements': 'off',
  'eslint/no-param-reassign': 'off',
  'house/no-loops': 'off',
  'house/no-mutation': 'off',
  'house/readonly-types': 'off',
};
