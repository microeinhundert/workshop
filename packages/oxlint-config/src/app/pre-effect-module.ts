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
  'effecttsgo/prefer-effect-record': 'off',
  'effecttsgo/prefer-effect-string': 'off',
  'effecttsgo/process-env': 'off',
  'eslint/no-restricted-globals': 'off',
  'eslint/no-restricted-properties': 'off',
  'import/no-nodejs-modules': 'off',
  'studio/no-array-destructuring': 'off',
  'studio/no-array-length-comparison': 'off',
  'studio/no-as-const': 'off',
  'studio/no-instanceof': 'off',
  'studio/no-interpolated-json': 'off',
  'studio/no-long-boolean-expression': 'off',
  'studio/no-loops': 'off',
  'studio/no-mutation': 'off',
  'studio/no-number-constructor': 'off',
  'studio/no-runtime-typeof': 'off',
  'studio/no-throw': 'off',
  'studio/no-url-constructor': 'off',
  'studio/prefer-effect-match': 'off',
  'studio/prefer-function-constant': 'off',
  'studio/prefer-lookup-table': 'off',
  'studio/prefer-number-step': 'off',
  'studio/prefer-predicate-callback': 'off',
  'studio/prefer-predicate-combinators': 'off',
  'studio/prefer-predicate-guard': 'off',
  'studio/prefer-predicate-type': 'off',
  'studio/prefer-string-concat': 'off',
  'studio/prefer-struct-assign': 'off',
};
