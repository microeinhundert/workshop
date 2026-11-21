import { describe } from '@effect/vitest';

import { ruleTester } from '#src/rule-tester.ts';
import { noMutation } from '#src/rules/no-mutation.ts';

describe('studio/no-mutation', () => {
  describe('accepts derived values and Effect containers', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [],
      valid: [
        'const next = { ...point, x: 1 };',
        'let count = 0; count += 1;',
        'let x; let y; [x, { y }] = pair;',
        'for (const point of points) {}',
        "import { Array } from 'effect'; const sorted = Array.sort(items, order); const reversed = Array.reverse(items);",
        "import { MutableHashMap, MutableRef, Ref } from 'effect'; MutableRef.set(state, 1); MutableHashMap.set(map, 'key', 1); Ref.set(ref, 1);",
        'const merged = Object.assign({}, defaults, overrides);',
        'const target = Object.assign(new EventTarget(), { src: "" });',
        'const sorted = items.toSorted(); const spliced = items.toSpliced(0, 1);',
      ],
    });
  });

  describe('allows a constructor to initialize its instance', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [],
      valid: [
        'class Point { constructor(x) { this.x = x; this.count = 0; this.count++; } }',
        'class Point { constructor(pair) { [this.x, this.y] = pair; } }',
        'class Point { constructor(x) { const set = () => { this.x = x; }; set(); } }',
      ],
    });
  });

  describe('reports writes to object members', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [
        {
          code: 'point.x = 1;',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'items[0] = 1;',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'point.x += 1;',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'point.x++;',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: '[point.x, point.y] = pair;',
          errors: 2,
        },
        {
          code: '({ x: point.x, y: point.y = 0, ...point.rest } = source);',
          errors: 3,
        },
        {
          code: '[[point.x], ...point.rest] = rows;',
          errors: 2,
        },
        {
          code: 'for (point.x of xs) {}',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'for (record.key in source) {}',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'class Counter { count = 0; increment() { this.count += 1; } }',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
        {
          code: 'class Counter { constructor() { function reset() { this.count = 0; } } }',
          errors: [
            {
              messageId: 'memberWrite',
            },
          ],
        },
      ],
      valid: [],
    });
  });

  describe('reports deletes and writes through global functions', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [
        {
          code: 'delete record.key;',
          errors: [
            {
              messageId: 'delete',
            },
          ],
        },
        {
          code: 'Object.assign(target, { key: 1 });',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: "Reflect.set(target, 'key', 1);",
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
      ],
      valid: [],
    });
  });

  describe('reports in-place array methods on values', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [
        {
          code: 'items.push(1);',
          errors: [
            {
              data: {
                method: 'push',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
        {
          code: 'const sorted = items.sort();',
          errors: [
            {
              data: {
                method: 'sort',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
        {
          code: 'items?.splice(0, 1);',
          errors: [
            {
              data: {
                method: 'splice',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
        {
          code: 'state.items.reverse();',
          errors: [
            {
              data: {
                method: 'reverse',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
        {
          code: "items['push'](1);",
          errors: [
            {
              data: {
                method: 'push',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
        {
          code: 'buffer.fill(0); buffer.copyWithin(0, 1); queue.shift(); queue.unshift(1); stack.pop();',
          errors: 5,
        },
      ],
      valid: [],
    });
  });
});
