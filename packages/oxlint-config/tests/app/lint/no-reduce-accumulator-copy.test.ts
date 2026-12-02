import { noReduceAccumulatorCopy } from '#src/app/lint/no-reduce-accumulator-copy.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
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

ruleTester.run('house/no-reduce-accumulator-copy', noReduceAccumulatorCopy, {
  invalid: [
    {
      code: 'items.reduce((acc, item) => Object.assign({}, acc, item), {});',
      errors: [
        {
          message:
            'Do not copy the reducer accumulator on every iteration; growing copies can cause quadratic work, and a fixed-size state is better written out field by field. Carry the state with `Array.mapAccum`, which returns the final state and the mapped items, and join the items afterwards with `Array.flatten`; or build the result without a reducer: `Array.flatMap` or `Array.filterMap` for a list, `Record.fromEntries` for a record. `Array.append` on a `Ref` or `MutableRef` fits only a value built up across effects, and still copies the list each time. `push` is not an alternative, `house/no-mutation` bans it.',
        },
      ],
      name: 'the message names forms house/no-mutation accepts',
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
      code: 'items.reduce((acc, item) => [acc.toSpliced(acc.length, 0, item), acc.toSorted(), acc.toReversed(), acc.with(0, item)], []);',
      errors: [ERROR, ERROR, ERROR, ERROR],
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
    {
      code: "import { Array } from 'effect'; const step = (walk, line) => ({ ...walk, links: [...walk.links, ...line] }); Array.reduce(items, { links: [] }, step);",
      errors: [SPREAD_ERROR, SPREAD_ERROR],
      name: 'spreads of the accumulator and of its property in a named arrow reducer',
    },
    {
      code: "import { Array, pipe } from 'effect'; const step = (walk, line) => ({ fence: walk.fence, links: [...walk.links, ...line] }); pipe(items, Array.reduce({ fence: 0, links: [] }, step));",
      errors: [SPREAD_ERROR],
      name: 'a spread of an accumulator property in a data-last Effect reduce',
    },
    {
      code: 'function step(acc, item) { return [...acc, item]; } items.reduce(step, []);',
      errors: [SPREAD_ERROR],
      name: 'a function declaration reducer',
    },
    {
      code: "import { Array as A } from 'effect'; const step = function (acc, item) { return { ...acc, [item.id]: item }; }; A.reduce(items, {}, step);",
      errors: [SPREAD_ERROR],
      name: 'an aliased Array import and a function expression',
    },
    {
      code: 'const step = (acc, item) => { const alias = acc; return [...alias, item]; }; items.reduce(step, []);',
      errors: [SPREAD_ERROR],
      name: 'a spread through a const alias',
    },
    {
      code: 'const step = (acc, item) => acc.concat(item); items.reduceRight(step, []);',
      errors: [ERROR],
      name: 'a copy call in a named native reducer',
    },
    {
      code: 'items.reduce((acc, item) => [...acc, item], []);',
      errors: [SPREAD_ERROR],
      name: 'a spread in an inline native reducer',
    },
    {
      code: 'items.reduce((acc, item) => ({ ...acc, [item.id]: item }), {});',
      errors: [SPREAD_ERROR],
      name: 'an object spread in an inline native reducer',
    },
    {
      code: "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => [...acc, item]);",
      errors: [SPREAD_ERROR],
      name: 'a spread in an inline Effect data-first reduce, which oxc missed',
    },
    {
      code: "import { Array, pipe } from 'effect'; pipe(items, Array.reduce([], (acc, item) => [...acc, item]));",
      errors: [SPREAD_ERROR],
      name: 'a spread in an inline Effect data-last reduce',
    },
    {
      code: "import { Array } from 'effect'; Array.reduceRight(items, { total: 0 }, (state, item) => ({ ...state, total: state.total + item }));",
      errors: [SPREAD_ERROR],
      name: 'a spread of a fixed-size state record',
    },
    {
      code: "import { Array, Option } from 'effect'; const step = (acc, item) => Option.match(item, { onNone: () => acc, onSome: (value) => [...acc, value] }); Array.reduce(items, [], step);",
      errors: [SPREAD_ERROR],
      name: 'a spread in a match handler of a named reducer',
    },
    {
      code: "import { Array, Option } from 'effect'; Array.reduce(items, [], (acc, item) => Option.match(item, { onNone: () => acc, onSome: (value) => Array.append(acc, value) }));",
      errors: [ERROR],
      name: 'a copy in a match handler of an inline reducer',
    },
    {
      code: 'const make = (limit) => (acc, item) => [...acc, item.slice(limit)]; items.reduce(make(1), []);',
      errors: [SPREAD_ERROR],
      name: 'a reducer an arrow factory returns',
    },
    {
      code: "import { Array } from 'effect'; function make(limit) { return (acc, item) => { return Array.append(acc, limit); }; } Array.reduce(items, [], make(1));",
      errors: [ERROR],
      name: 'a reducer a function declaration factory returns',
    },
    {
      code: "import { Array } from 'effect'; Array.reduce(items, { lines: [] }, (acc, item) => ({ lines: Array.append(acc.lines, item) }));",
      errors: [ERROR],
      name: 'an Effect copier on a property of the accumulator',
    },
    {
      code: 'items.reduce((acc, item) => ({ lines: acc.lines.concat(item) }), { lines: [] });',
      errors: [ERROR],
      name: 'an array copy method on a property that starts as an array',
    },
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
      code: "import { Array, Struct } from 'effect'; Array.reduce(items, {}, (acc, item) => Struct.assign(acc, item));",
      errors: [ERROR],
      name: 'Struct.assign copies the accumulator',
    },
  ],
  valid: [
    "import { Array, pipe } from 'effect'; Array.reduce(items, [], (acc, item) => pipe(item, Array.append(acc)));",
    "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => Array.append(item)(item.tags));",

    "items.reduce((acc, item) => ({ text: acc.text.concat(item) }), { text: '' });",
    "import { Array } from 'effect'; Array.reduce(items, 0, (total, item) => total + item.size);",
    "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => { acc.push(item); return acc; });",
    "import { Array } from 'effect'; Array.reduce(items, [], (acc, item) => Array.append(item.tags, acc));",
    "import { Array, Record } from 'effect'; Array.reduce(items, {}, (acc, item) => Record.set(acc, item));",
    "import { Array } from 'effect'; Array.map(items, (acc, item) => Array.append(acc, item));",
    "import { Array } from 'effect'; const combine = (acc, item) => Array.append(acc, item); Array.map(items, combine);",
    'const step = (acc, item) => [...acc, item]; const run = () => step([], 1);',
    'const step = (acc, item) => ({ total: acc.total + item.size, tags: [...item.tags] }); items.reduce(step, { total: 0 });',
    'items.reduce((acc, item) => { acc.push(item); return acc; }, []);',
    'items.reduce((acc, item) => Object.assign(acc, item), {});',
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
    'items.reduce((acc, item) => [item, ...item.tags], []);',
    'items.reduce((acc, item) => { const snapshot = () => [...acc]; return acc; }, []);',
    "import { Array, Option } from 'effect'; const step = (acc, item) => Option.match(item, { onNone: () => acc, onSome: (value) => Array.append(value, 1) }); items.reduce(step, []);",
  ],
});
