import { preferArraySortWith } from '#src/app/lint/prefer-array-sort-with.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'arraySortWith',
};

ruleTester.run('studio/prefer-array-sort-with', preferArraySortWith, {
  invalid: [
    {
      code: 'const sorted = Array.sort(items, Order.mapInput(Order.String, (item) => item.name));',
      errors: [ERROR],
      name: 'the data-first sort by a mapped order',
    },
    {
      code: 'const sorted = pipe(items, Array.sort(Order.mapInput(Order.String, (item) => item.name)));',
      errors: [ERROR],
      name: 'the data-last sort by a mapped order',
    },
    {
      code: "import { Array as Arr, Order as Ord } from 'effect'; const sorted = Arr.sort(items, Ord.mapInput(Ord.Number, size));",
      errors: [ERROR],
      name: 'the sort under local import names',
    },
  ],
  valid: [
    {
      code: 'const sorted = Array.sortWith(items, (item) => item.name, Order.String);',
      name: 'the sort by a derived key already written with sortWith',
    },
    {
      code: 'const sorted = Array.sort(items, Order.String);',
      name: 'a sort by a plain order',
    },
    {
      code: 'const sorted = Array.sort(items, byName);',
      name: 'a sort by a named order',
    },
    {
      code: "import { Array, Order } from 'effect'; const sorted = pipe(items, Array.sort(Order.mapInput((item) => item.name)));",
      name: 'a data-last mapInput without its own order',
    },
    {
      code: 'const sorted = items.sort(Order.mapInput(Order.String, (item) => item.name));',
      name: 'a native sort',
    },
  ],
});
