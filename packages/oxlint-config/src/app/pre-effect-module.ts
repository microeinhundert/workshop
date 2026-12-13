import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The rules a module that runs before Effect loads turns off, for the files of an override (`{ files, rules:
 * PRE_EFFECT_MODULE_RULES }`), such as a bin's check of the platform and Node version that must run on whatever Node
 * starts it. Each rule asks for a module or a service of Effect, or for one of its idioms, in place of the language's
 * own arrays, strings, numbers, comparisons and errors and the platform's globals and builtins; a module that may not
 * import Effect has only the latter. State why the files may not import Effect where the override names them.
 */
export const PRE_EFFECT_MODULE_RULES: NonNullable<OxlintConfig['rules']> = {
  'effecttsgo/crypto-random-uuid': 'off',
  'effecttsgo/global-console': 'off',
  'effecttsgo/global-date': 'off',
  'effecttsgo/global-fetch': 'off',
  'effecttsgo/global-json': 'off',
  'effecttsgo/global-random': 'off',
  'effecttsgo/global-timers': 'off',
  'effecttsgo/new-promise': 'off',
  'effecttsgo/node-builtin-import': 'off',
  'effecttsgo/prefer-effect-array': 'off',
  'effecttsgo/prefer-effect-number': 'off',
  'effecttsgo/prefer-effect-record': 'off',
  'effecttsgo/prefer-effect-string': 'off',
  'effecttsgo/process-env': 'off',
  'eslint/no-restricted-globals': 'off',
  'eslint/no-restricted-properties': 'off',
  'house/no-array-destructuring': 'off',
  'house/no-array-index-read': 'off',
  'house/no-array-length-comparison': 'off',
  'house/no-as-const': 'off',
  'house/no-instanceof': 'off',
  'house/no-interpolated-json': 'off',
  'house/no-long-boolean-expression': 'off',
  'house/no-loops': 'off',
  'house/no-mutation': 'off',
  'house/no-number-constructor': 'off',
  'house/no-runtime-typeof': 'off',
  'house/no-throw': 'off',
  'house/no-url-constructor': 'off',
  'house/prefer-effect-match': 'off',
  'house/prefer-function-constant': 'off',
  'house/prefer-lookup-table': 'off',
  'house/prefer-number-step': 'off',
  'house/prefer-predicate-callback': 'off',
  'house/prefer-predicate-combinators': 'off',
  'house/prefer-predicate-guard': 'off',
  'house/prefer-predicate-type': 'off',
  'house/prefer-string-concat': 'off',
  'house/prefer-string-emptiness': 'off',
  'house/prefer-struct-assign': 'off',
  'import/no-nodejs-modules': 'off',
  // The shared preset turns this off for `house/no-reduce-accumulator-copy`, which covers reducers but not loops; here
  // `house/no-loops` and `house/no-mutation` are off, so oxc's check of a spread in a loop stays, and its advice to
  // push is allowed. A spread in a reducer is reported by both.
  'oxc/no-accumulating-spread': 'error',
};
