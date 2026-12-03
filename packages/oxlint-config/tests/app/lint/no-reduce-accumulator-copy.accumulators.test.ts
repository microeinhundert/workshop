import { noReduceAccumulatorCopy } from '#src/app/lint/no-reduce-accumulator-copy.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected copy reports.
 */
const ERROR = {
  messageId: 'accumulatorCopy',
};

/**
 * The diagnostic a spread inside a reducer reports.
 */
const SPREAD_ERROR = {
  messageId: 'accumulatorSpread',
};

ruleTester.run('house/no-reduce-accumulator-copy, destructured accumulators, named initial values and call spreads', noReduceAccumulatorCopy, {
  invalid: [
    {
      code: 'items.reduce(({ links }, line) => ({ links: [...links, line] }), { links: [] });',
      errors: [SPREAD_ERROR],
      name: 'a spread of a destructured accumulator binding',
    },
    {
      code: "import { Array } from 'effect'; Array.reduce(items, { links: [] }, ({ links }, line) => ({ links: Array.append(links, line) }));",
      errors: [ERROR],
      name: 'an Effect copier on a destructured accumulator binding',
    },
    {
      code: 'items.reduce(function ({ links: seen }, line) { return { links: [...seen, line] }; }, { links: [] });',
      errors: [SPREAD_ERROR],
      name: 'a renamed binding of a destructured accumulator in a function expression',
    },
    {
      code: 'const START = { lines: [] };\nitems.reduce((acc, item) => ({ lines: acc.lines.concat(item) }), START);',
      errors: [ERROR],
      name: 'an array copy method on a property when the initial value is a const bound to an object literal',
    },
    {
      code: 'const START = { lines: [] } as const;\nitems.reduce((acc, item) => ({ lines: acc.lines.concat(item) }), START);',
      errors: [ERROR],
      name: 'an array copy method on a property when the initial value is a const bound to an object literal under as const',
    },
  ],
  valid: ['items.reduce((acc, item) => acc.length + Math.max(...acc), []);', 'items.reduce((acc, item) => new Set(item, ...acc), []);', "const START = { text: '' };\nitems.reduce((acc, item) => ({ text: acc.text.concat(item) }), START);"],
});
