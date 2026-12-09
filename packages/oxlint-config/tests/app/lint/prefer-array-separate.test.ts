import { preferArraySeparate } from '#src/app/lint/prefer-array-separate.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arraySeparate',
};

ruleTester.run('house/prefer-array-separate', preferArraySeparate, {
  invalid: [
    {
      code: "import { Array, Function } from 'effect'; const [loaded, broken] = Array.partition(results, Function.identity);",
      errors: [ERROR],
      name: 'the data-first form with Function.identity',
    },
    {
      code: "import { Array, identity } from 'effect'; const [loaded, broken] = Array.partition(results, identity);",
      errors: [ERROR],
      name: 'identity imported on its own',
    },
    {
      code: "import { Array, Function, pipe } from 'effect'; const [loaded, broken] = pipe(results, Array.partition(Function.identity));",
      errors: [ERROR],
      name: 'the data-last form in a pipe',
    },
    {
      code: "import { Array } from 'effect'; const [loaded, broken] = Array.partition(results, (result) => result);",
      errors: [ERROR],
      name: 'an inline function that returns its argument',
    },
    {
      code: "import { Array as Arr, Function as Fn } from 'effect'; const [loaded, broken] = Arr.partition(results, Fn.identity);",
      errors: [ERROR],
      name: 'aliased imports',
    },
  ],
  valid: [
    "import { Array } from 'effect'; const [loaded, broken] = Array.separate(results);",
    "import { Array } from 'effect'; const [kept, dropped] = Array.partition(numbers, (n) => (n > 0 ? Result.succeed(n) : Result.fail(n)));",
    "import { Array } from 'effect'; const [kept, dropped] = Array.partition(numbers, classify);",
    "import { Array } from 'effect'; const [kept, dropped] = Array.partition(numbers, (n, index) => index);",
    "import { Function } from 'effect'; const [kept, dropped] = partition(numbers, Function.identity);",
  ],
});
