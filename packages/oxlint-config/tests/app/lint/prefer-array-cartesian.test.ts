import { preferArrayCartesian } from '#src/app/lint/prefer-array-cartesian.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arrayCartesian',
};

ruleTester.run('house/prefer-array-cartesian', preferArrayCartesian, {
  invalid: [
    {
      code: "import { Array } from 'effect'; const cases = Array.flatMap(views, (view) => { return Array.map(seconds, (second) => { return `${view}_${second}`; }); });",
      errors: [
        {
          message:
            'This pairs every element of one array with every element of another, which `Array.cartesianWith(first, second, combine)` does by name (`Array.cartesian(first, second)` for the pairs themselves), not an `Array.map` nested in an `Array.flatMap`.',
        },
      ],
      name: 'a map nested in a flatMap',
    },
    {
      code: "import { Array as A, pipe } from 'effect'; const cases = pipe(views, A.flatMap((view) => A.map(seconds, (second) => [view, second])));",
      errors: [ERROR],
      name: 'the data-last form with expression bodies, under an aliased import',
    },
    {
      code: "import { Array } from 'effect'; const cases = Array.flatMap(views, (view) => seconds.pipe(Array.map((second) => frame(view, second))));",
      errors: [ERROR],
      name: 'the inner map in a pipe',
    },
  ],
  valid: [
    {
      code: "import { Array } from 'effect'; const cases = Array.cartesianWith(views, seconds, (view, second) => `${view}_${second}`);",
      name: 'the function itself',
    },
    {
      code: "import { Array } from 'effect'; const cases = Array.flatMap(views, (view) => Array.map(view.seconds, (second) => frame(view, second)));",
      name: 'an inner array read from the outer element',
    },
    {
      code: "import { Array } from 'effect'; const rows = Array.flatMap(views, (view, index) => Array.map(seconds, (second) => frame(index, second)));",
      name: 'a callback that reads the index',
    },
    {
      code: "import { Array } from 'effect'; const names = Array.flatMap(views, (view) => { const shown = nameOf(view); return Array.map(seconds, (second) => frame(shown, second)); });",
      name: 'a step between the two, run once per outer element',
    },
    {
      code: "import { Array } from 'effect'; const all = Array.flatMap(views, (view) => Array.map(secondsOf(), Struct.get(view)));",
      name: 'an inner function written point-free',
    },
  ],
});
