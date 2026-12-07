import { noReduceAccumulatorCopy } from '#src/app/lint/no-reduce-accumulator-copy.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected copy reports.
 */
const ERROR = {
  messageId: 'accumulatorCopy',
};

ruleTester.run('house/no-reduce-accumulator-copy, data-last copiers applied or piped', noReduceAccumulatorCopy, {
  invalid: [
    {
      code: "import { Array, pipe } from 'effect'; pipe(items, Array.reduce([], (acc, item) => Array.append(item)(acc)));",
      errors: [ERROR],
      name: 'a data-last copier applied to the accumulator',
    },
    {
      code: "import { Array, pipe } from 'effect'; Array.reduce(items, [], (acc, item) => pipe(acc, Array.append(item)));",
      errors: [ERROR],
      name: 'a data-last copier piped from the accumulator',
    },
    {
      code: "import { Array, Function } from 'effect'; Array.reduce(items, [], (acc, item) => Function.pipe(acc, Array.append(item)));",
      errors: [ERROR],
      name: 'a data-last copier piped from the accumulator through Function.pipe',
    },
  ],
  valid: ["import { Array, pipe } from 'effect'; Array.reduce(items, [], (acc, item) => pipe(item, Array.append(acc)));"],
});
