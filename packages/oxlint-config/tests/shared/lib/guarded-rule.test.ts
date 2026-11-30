import { assert, describe, it } from '@effect/vitest';
import { Function, Option } from 'effect';

import { guardedRule } from '#src/shared/lib/guarded-rule.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that throws from `create`.
 */
const createCrash = guardedRule('create-crash', {
  create: () => {
    Option.getOrThrow(Option.none());

    return {};
  },
});

/**
 * A rule that throws from a visitor.
 */
const visitorCrash = guardedRule('visitor-crash', {
  create: () => {
    return {
      Program: () => {
        Option.getOrThrow(Option.none());
      },
    };
  },
});

/**
 * A rule that reports on every file.
 */
const sound = guardedRule('sound', {
  create: (context) => {
    return {
      Program: (node) => {
        context.report({
          message: 'seen',
          node,
        });
      },
    };
  },
});

describe('guardedRule', () => {
  it('returns a rule written with createOnce as it is', () => {
    const rule = {
      createOnce: Function.constant({}),
    };

    assert.strictEqual(guardedRule('once', rule), rule);
  });
});

ruleTester.run('studio/guarded-rule create', createCrash, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: /^getOrThrow called on a None.* \(the rule studio\/create-crash crashed and reports no more in this run\)$/u,
        },
      ],
      name: 'the first crash is reported once, cause first',
    },
  ],
  valid: [],
});

ruleTester.run('studio/guarded-rule create, next file', createCrash, {
  invalid: [],
  valid: [
    {
      code: 'const second = 2;',
      name: 'a crashed rule stays quiet on the next file',
    },
  ],
});

ruleTester.run('studio/guarded-rule visitor', visitorCrash, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: /^getOrThrow called on a None.* \(the rule studio\/visitor-crash crashed/u,
        },
      ],
      name: 'a visitor crash is reported once, cause first',
    },
  ],
  valid: [],
});

ruleTester.run('studio/guarded-rule visitor, next file', visitorCrash, {
  invalid: [],
  valid: [
    {
      code: 'const second = 2;',
      name: 'a crashed visitor stays quiet on the next file',
    },
  ],
});

ruleTester.run('studio/guarded-rule sound', sound, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: 'seen',
        },
      ],
      name: 'a rule that does not crash reports as before',
    },
    {
      code: 'const second = 2;',
      errors: [
        {
          message: 'seen',
        },
      ],
      name: 'and on every file',
    },
  ],
  valid: [],
});
