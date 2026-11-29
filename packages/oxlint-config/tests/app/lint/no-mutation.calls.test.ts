import { describe } from '@effect/vitest';

import { noMutation } from '#src/app/lint/no-mutation.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/no-mutation calls', () => {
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
        {
          code: "Object['assign'](target, { key: 1 });",
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'globalThis.Object.assign(target, { key: 1 });',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'const { assign } = Object; assign(target, { key: 1 });',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'const write = Reflect.set; write(target, "key", 1);',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'Object.assign.call(null, target, { key: 1 });',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'Object.assign.apply(null, [target, { key: 1 }]);',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
        {
          code: 'Object.assign.apply(null, args);',
          errors: [
            {
              messageId: 'mutatingFunction',
            },
          ],
        },
      ],
      valid: ['Object.assign.call(null, {}, defaults);', 'Object.assign.apply(null, [{}, defaults]);', 'const Object = { assign: (target) => target }; Object.assign(target, { key: 1 });', 'const { assign } = Object; const merged = assign({}, defaults);'],
    });
  });

  describe('reports in-place array methods on values', () => {
    ruleTester.run('studio/no-mutation', noMutation, {
      invalid: [
        {
          code: "import { items } from './state'; items.push(x);",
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
        {
          code: "import { List } from 'immutable-ish'; List.reverse(items);",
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
          code: 'Array.prototype.push.call(items, 1);',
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
          code: '[].sort.apply(items, [order]);',
          errors: [
            {
              data: {
                method: 'sort',
              },
              messageId: 'mutatingMethod',
            },
          ],
        },
      ],
      valid: [
        "import * as Arr from 'effect/Array'; const reversed = Arr.reverse(items);",
        "import { Array as Arr } from 'effect'; const sorted = Arr.sort(items, order);",
        'items.map.call(items, format);',
        "import { Router } from '@effect/ui'; const navigate = Router.push(StudioRoute, route);",
      ],
    });
  });
});
