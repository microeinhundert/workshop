import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { noDomRectEquality } from '#src/app/lint/no-dom-rect-equality.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The comparisons the rule rejects, one report each.
 */
const RECT_COMPARISONS = [
  'expect(first.getBoundingClientRect()).toStrictEqual(second.getBoundingClientRect());',
  'expect(first.getBoundingClientRect()).toEqual(second.getBoundingClientRect());',
  'expect(first.getBoundingClientRect()).toEqual(place);',
  'expect(place).toStrictEqual(second.getBoundingClientRect());',
  'expect(first.getBoundingClientRect()).not.toEqual(second.getBoundingClientRect());',
  'const play = async () => { await expect(first.getBoundingClientRect()).toStrictEqual(second.getBoundingClientRect()); };',
  'const before = button.getBoundingClientRect(); press(button); expect(button.getBoundingClientRect()).toStrictEqual(before);',
  'const before = button.getBoundingClientRect(); const after = moved.getBoundingClientRect(); expect(after).toEqual(before);',
  'expect(range.getBoundingClientRect() as DOMRect).toStrictEqual(place);',
  'expect(new DOMRect(0, 0, 10, 10)).toEqual(place);',
  'expect(place).toEqual(DOMRect.fromRect({ width: 10 }));',
  'expect(first.getBoundingClientRect()).toMatchObject(second.getBoundingClientRect());',
  'assert.deepStrictEqual(first.getBoundingClientRect(), second.getBoundingClientRect());',
  'assert.deepEqual(place, second.getBoundingClientRect());',
  'assert.notDeepEqual(first.getBoundingClientRect(), place);',
  "import { expect } from 'storybook/test'; expect(first.getBoundingClientRect()).toStrictEqual(second.getBoundingClientRect());",
  "import { assert } from 'vite-plus/test'; assert.deepStrictEqual(first.getBoundingClientRect(), second.getBoundingClientRect());",
];

ruleTester.run('house/no-dom-rect-equality', noDomRectEquality, {
  invalid: Array.map(RECT_COMPARISONS, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'rectEquality',
        },
      ],
    };
  }),
  valid: [
    'expect(first.getBoundingClientRect().width).toBe(width);',
    'expect(first.getBoundingClientRect().toJSON()).toStrictEqual(second.getBoundingClientRect().toJSON());',
    'const { left, top } = first.getBoundingClientRect(); expect({ left, top }).toStrictEqual({ left: 0, top: 0 });',
    'const before = button.getBoundingClientRect().toJSON(); expect(button.getBoundingClientRect().toJSON()).toStrictEqual(before);',
    'expect(first.getBoundingClientRect()).toBeDefined();',
    'assert.strictEqual(first.getBoundingClientRect().left, second.getBoundingClientRect().left);',
    {
      code: "import { expect } from './local.ts'; expect(first.getBoundingClientRect()).toStrictEqual(second.getBoundingClientRect());",
      name: 'an expect that is no test framework’s',
    },
    {
      code: 'expect(placeOf(first)).toStrictEqual(placeOf(second));',
      name: 'a gap on purpose: a rectangle a function gives, whose type the rule cannot read',
    },
    {
      code: 'expect(first.getBoundingClientRect()).toBe(second.getBoundingClientRect());',
      name: 'a comparison of identity, which fails by itself',
    },
  ],
});

describe('house/no-dom-rect-equality', () => {
  it('names what to compare instead', () => {
    assert.include(messageOf(noDomRectEquality, 'rectEquality'), '`toJSON()`');
  });
});
