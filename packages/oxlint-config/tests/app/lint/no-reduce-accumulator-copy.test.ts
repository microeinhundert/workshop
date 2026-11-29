import { noReduceAccumulatorCopy } from '#src/app/lint/no-reduce-accumulator-copy.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'accumulatorCopy',
};

ruleTester.run('studio/no-reduce-accumulator-copy', noReduceAccumulatorCopy, {
  invalid: [
    {
      code: 'items.reduce((acc, item) => Object.assign({}, acc, item), {});',
      errors: [
        {
          message:
            'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work. Build the result without a reducer: `Array.flatMap` or `Array.filterMap` for a list, `Record.fromEntries` for a record, or `Array.append` on a `Ref` or `MutableRef` when the value is built up over time. `push` is not an alternative, `studio/no-mutation` bans it.',
        },
      ],
      name: 'the message names forms studio/no-mutation accepts',
    },
    {
      code: 'items.reduce((acc, item) => Object.assign({}, acc, { [item.id]: item }), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduceRight((acc, item) => Object.assign({}, acc, item), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item, index, array) => Object.assign({}, acc, item), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce(acc => Object.assign({}, acc), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce(function (acc, item) { return Object.assign({}, item, acc); }, {});',
      errors: [ERROR],
    },
    {
      code: "items['reduce'](((acc, item) => Object['assign']({}, acc, item)), {});",
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc = {}, item) => Object.assign({}, acc, item), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => { const alias = acc; return Object.assign({}, alias, item); }, {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => Object.assign({}, acc as State, item), {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => { const next = Object.assign({}, acc); next[item.id] = item; return next; }, {});',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => acc.concat([item]), []);',
      errors: [ERROR],
    },
    {
      code: "items.reduceRight((acc, item, index) => acc['concat']([item]), [] as Item[]);",
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => { const next = acc.slice(); next.push(item); return next; }, []);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => { const alias = acc; return alias.concat(item); }, []);',
      errors: [ERROR],
    },
    {
      code: 'const initial = []; items.reduce((acc, item) => acc.concat(item), initial);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => { const next = Array.from(acc); next.push(item); return next; }, []);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => acc.toSpliced(acc.length, 0, item), []);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => acc.toSorted(), []);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => acc.toReversed(), []);',
      errors: [ERROR],
    },
    {
      code: 'items.reduce((acc, item) => acc.with(0, item), []);',
      errors: [ERROR],
    },
    {
      code: "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => acc.concat(item));",
      errors: [ERROR],
      name: 'the Effect data-first reduce',
    },
    {
      code: "import { Array, pipe } from 'effect'; pipe(items, Array.reduceRight({}, (acc, item) => Object.assign({}, acc, item)));",
      errors: [ERROR],
      name: 'the Effect data-last reduceRight',
    },
    {
      code: "import { Array } from 'effect'; Array.reduce(items, Array.empty(), (acc, item) => Array.append(acc, item));",
      errors: [ERROR],
      name: 'an appended copy',
    },
    {
      code: "import { Array } from 'effect'; items.reduce((acc, item) => Array.appendAll(acc, item.tags), []);",
      errors: [ERROR],
      name: 'an appended copy of many in a native reduce',
    },
    {
      code: "import { Array as A } from 'effect'; A.reduce(items, [], (acc, item) => { const alias = acc; return A.prepend(alias, item); });",
      errors: [ERROR],
      name: 'a prepended copy through an alias',
    },
    {
      code: "import { Array, Record } from 'effect'; Array.reduce(items, Record.empty(), (acc, item) => Record.set(acc, item.id, item));",
      errors: [ERROR],
      name: 'a record set copy',
    },
  ],
  valid: [
    "import { Array } from 'effect'; Array.reduce(items, 0, (total, item) => total + item.size);",
    "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => { acc.push(item); return acc; });",
    "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => Array.append(item.tags, acc));",
    "import { Array, pipe } from 'effect'; pipe(items, Array.reduce([], (acc, item) => Array.append(item)(acc)));",
    "import { Array, Record } from 'effect'; Array.reduce(items, {}, (acc, item) => Record.set(acc, item));",
    "import { Array } from 'effect'; Array.map(items, (acc, item) => Array.append(acc, item));",
    "import { Array } from 'effect'; Array.reduce(items, [], combine); const combine = (acc, item) => Array.append(acc, item);",
    'items.reduce((acc, item) => { acc.push(item); return acc; }, []);',
    'items.reduce((acc, item) => Object.assign(acc, item), {});',
    'items.reduce((acc, item) => Object.assign(acc, acc, item), {});',
    'items.reduce((acc, item) => { acc[item.id] = { ...item }; return acc; }, {});',
    'items.reduce((acc, item) => { acc.push(Object.assign({}, item)); return acc; }, []);',
    'items.reduce((acc, item) => { acc.push(item.slice()); return acc; }, []);',
    "items.reduce((acc, item) => acc.concat(item), '');",
    'items.reduce((acc, item) => acc.concat(item), customCollection);',
    'function copy(acc) { return Object.assign({}, acc); }',
    'items.map((acc, item) => Object.assign({}, acc));',
    'items.reduce((acc, item) => { function copy(acc) { return Object.assign({}, acc); } return acc; }, {});',
    'items.reduce((acc, item) => { const snapshot = () => Object.assign({}, acc); return acc; }, {});',
    'items.reduce((acc, item) => { { const acc = {}; Object.assign({}, acc); } return acc; }, {});',
    'const Object = custom; items.reduce((acc, item) => Object.assign({}, acc), {});',
    'function run(Object) { return items.reduce((acc, item) => Object.assign({}, acc), {}); }',
    'const Array = custom; items.reduce((acc, item) => Array.from(acc), []);',
    'items.reduce((acc, item) => { let alias = acc; alias = item; return Object.assign({}, alias); }, {});',
    // Spread copies are owned by the native oxc/no-accumulating-spread rule.
    'items.reduce((acc, item) => [...acc, item], []);',
    'items.reduce((acc, item) => ({ ...acc, [item.id]: item }), {});',
  ],
});
