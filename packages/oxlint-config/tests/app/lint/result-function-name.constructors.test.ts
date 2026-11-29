import { describe } from '@effect/vitest';
import { Array } from 'effect';

import { resultFunctionName } from '#src/app/lint/result-function-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of Effect's `Result`.
 */
const RESULT = "import { Result } from 'effect';\n";

/**
 * The functions of `effect`'s `Result` module that produce a `Result` (checked against `Result.ts` of effect 4.1.6).
 */
const FUNCTIONS: readonly string[] = [
  'all',
  'andThen',
  'bind',
  'bindTo',
  'fail',
  'filterOrFail',
  'flatMap',
  'flip',
  'fromNullishOr',
  'fromOption',
  'gen',
  'let',
  'liftPredicate',
  'map',
  'mapBoth',
  'mapError',
  'orElse',
  'succeed',
  'succeedSome',
  'tap',
  'transposeMapOption',
  'transposeOption',
  'try',
];

/**
 * The values of `effect`'s `Result` module that are a `Result`.
 */
const VALUES: readonly string[] = ['Do', 'failVoid', 'succeedNone', 'void'];

/**
 * The names `effect`'s `Result` module does not export.
 */
const UNKNOWN: readonly string[] = ['tapError', 'zip', 'zipWith'];

/**
 * The dual functions of `effect`'s `Result` module with the number of arguments of their data-first form; a call with
 * one argument fewer is the data-last form, which returns a function, not a `Result`.
 */
const DUALS: readonly (readonly [string, number])[] = [
  ['andThen', 2],
  ['bind', 3],
  ['bindTo', 2],
  ['filterOrFail', 3],
  ['flatMap', 2],
  ['fromNullishOr', 2],
  ['fromOption', 2],
  ['let', 3],
  ['liftPredicate', 3],
  ['map', 2],
  ['mapBoth', 2],
  ['mapError', 2],
  ['orElse', 2],
  ['tap', 2],
  ['transposeMapOption', 2],
];

describe('studio/result-function-name constructors', () => {
  ruleTester.run('studio/result-function-name', resultFunctionName, {
    invalid: [
      ...Array.map(FUNCTIONS, (name) => {
        return {
          code: `${RESULT}const build = (input: string) => { return Result.${name}(input, input, input); };`,
          errors: [
            {
              messageId: 'resultWithoutRequire',
            },
          ],
          name: `a function that returns a data-first call of Result.${name}`,
        };
      }),
      ...Array.map(VALUES, (name) => {
        return {
          code: `${RESULT}const build = () => { return Result.${name}; };`,
          errors: [
            {
              messageId: 'resultWithoutRequire',
            },
          ],
          name: `a function that returns Result.${name}`,
        };
      }),
    ],
    valid: [
      ...Array.map(UNKNOWN, (name) => {
        return {
          code: `${RESULT}const build = (input: string) => { return Result.${name}(input); };`,
          name: `a function that returns a call of Result.${name}, which effect does not export`,
        };
      }),
      ...Array.map(DUALS, ([name, arity]) => {
        const args = Array.join(Array.replicate('input', arity - 1), ', ');

        return {
          code: `${RESULT}const build = (input: string) => { return Result.${name}(${args}); };`,
          name: `a function that returns the data-last Result.${name}, which is a function`,
        };
      }),
      ...Array.map(FUNCTIONS, (name) => {
        return {
          code: `${RESULT}const build = () => { return Result.${name}; };`,
          name: `a function that returns Result.${name} itself, which is a function`,
        };
      }),
    ],
  });
});
