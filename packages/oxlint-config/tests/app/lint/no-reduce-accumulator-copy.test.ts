import { noReduceAccumulatorCopy } from '#src/app/lint/no-reduce-accumulator-copy.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a copier call in a reducer reports.
 */
const COPY = {
  messageId: 'accumulatorCopy',
};

/**
 * The diagnostic a spread in a reducer reports.
 */
const SPREAD = {
  messageId: 'accumulatorSpread',
};

/**
 * Source that imports `Array` and `Record` from Effect, then holds the body.
 */
const withEffect = (body: string): string => {
  return `import { Array, Record, Struct } from 'effect';\n${body}`;
};

ruleTester.run('house/no-reduce-accumulator-copy', noReduceAccumulatorCopy, {
  invalid: [
    {
      code: 'items.reduce((acc, item) => ({ ...acc, [item.id]: item }), {});',
      errors: [SPREAD],
      name: 'an object spread in a native reduce',
    },
    {
      code: 'items.reduce((acc, item) => [...acc, item], []);',
      errors: [SPREAD],
      name: 'an array spread in a native reduce',
    },
    {
      code: 'items.reduceRight(function (acc, item) { return [item, ...acc]; }, []);',
      errors: [SPREAD],
      name: 'a spread in a function expression of reduceRight',
    },
    {
      code: 'items.reduce((state, item) => ({ ...state, links: [...state.links, item] }), initial);',
      errors: [SPREAD, SPREAD],
      name: 'the spread of the accumulator and of a property of it',
    },
    {
      code: withEffect('Array.reduce(items, [], (acc, item) => [...acc, item]);'),
      errors: [SPREAD],
      name: 'a spread in the data-first Effect Array.reduce',
    },
    {
      code: withEffect('pipe(items, Array.reduce({}, (acc, item) => ({ ...acc, [item.id]: item })));'),
      errors: [SPREAD],
      name: 'a spread in the data-last Effect Array.reduce',
    },
    {
      code: withEffect('items.reduce((acc, item) => Array.append(acc, item), []);'),
      errors: [COPY],
      name: 'the data-first copier Array.append',
    },
    {
      code: withEffect('items.reduce((acc, item) => Record.set(acc, item.id, item), {});'),
      errors: [COPY],
      name: 'the data-first copier Record.set',
    },
    {
      code: withEffect('items.reduce((acc, item) => Struct.assign(acc, item), {});'),
      errors: [COPY],
      name: 'the data-first copier Struct.assign',
    },
    {
      code: withEffect('items.reduce((acc, item) => Array.prependAll(acc.list, item), {});'),
      errors: [COPY],
      name: 'a copier of a property of the accumulator',
    },
  ],
  valid: [
    {
      code: 'items.reduce((acc, item) => acc + item.size, 0);',
      name: 'a sum',
    },
    {
      code: 'items.reduce((acc, item) => Math.max(...acc, item), []);',
      name: 'a spread into the arguments of a call',
    },
    {
      code: 'items.reduce((acc, item) => [...item.parts], []);',
      name: 'a spread of something that is not the accumulator',
    },
    {
      code: 'items.reduce((acc, item) => { const acc2 = { ...item }; return acc2; }, {});',
      name: 'a spread of an item',
    },
    {
      code: 'items.reduce((acc, acc2) => ((acc) => ({ ...acc }))(acc2), {});',
      name: 'a spread of a shadowing parameter',
    },
    {
      code: 'const copy = { ...state };',
      name: 'a spread outside a reducer',
    },
    {
      code: 'const run = (acc, item) => [...acc, item]; items.map(run);',
      name: 'a function that is no reducer',
    },
    {
      code: withEffect('items.reduce((acc, item) => Array.append(item, acc), []);'),
      name: 'a copier whose first argument is not the accumulator',
    },
    {
      code: withEffect('const reducer = (acc, item) => [...acc, item]; items.reduce(reducer, []);'),
      name: 'a reducer passed by name (accepted gap)',
    },
  ],
});
