import { assert, describe, it } from '@effect/vitest';
import { Function, MutableRef, Option } from 'effect';

import { guardedRule } from '#src/shared/lib/guarded-rule.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule that throws from `create`.
 */
const createCrash = guardedRule('atlas/create-crash', {
  create: () => {
    Option.getOrThrow(Option.none());

    return {};
  },
});

/**
 * A rule that throws from a visitor.
 */
const visitorCrash = guardedRule('atlas/visitor-crash', {
  create: () => {
    return {
      Program: () => {
        Option.getOrThrow(Option.none());
      },
    };
  },
});

/**
 * A rule that throws an error wrapping another, with a message of two lines.
 */
const wrappedCrash = guardedRule('atlas/wrapped-crash', {
  create: () => {
    throw new Error('the outer failure\nwith a second line', {
      cause: new Error('the root failure'),
    });
  },
});

/**
 * The rule that throws from `create`, as it is after crashing on an earlier file.
 */
const crashedCreate = guardedRule('atlas/create-crash', createCrash, MutableRef.make(true));

/**
 * The rule that throws from a visitor, as it is after crashing on an earlier file.
 */
const crashedVisitor = guardedRule('atlas/visitor-crash', visitorCrash, MutableRef.make(true));

/**
 * A rule that reports on every file.
 */
const sound = guardedRule('atlas/sound', {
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

    assert.strictEqual(guardedRule('atlas/once', rule), rule);
  });
});

ruleTester.run('atlas/guarded-rule create', createCrash, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: /^getOrThrow called on a None at .*guarded-rule\.test\.ts:\d+:\d+\) \(the rule atlas\/create-crash crashed and reports no more in this run\)$/u,
        },
      ],
      name: 'the first crash is reported once, cause first',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/guarded-rule create, next file', crashedCreate, {
  invalid: [],
  valid: [
    {
      code: 'const second = 2;',
      name: 'a crashed rule stays quiet on the next file',
    },
  ],
});

ruleTester.run('atlas/guarded-rule visitor', visitorCrash, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: /^getOrThrow called on a None.* \(the rule atlas\/visitor-crash crashed/u,
        },
      ],
      name: 'a visitor crash is reported once, cause first',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/guarded-rule visitor, next file', crashedVisitor, {
  invalid: [],
  valid: [
    {
      code: 'const second = 2;',
      name: 'a crashed visitor stays quiet on the next file',
    },
  ],
});

ruleTester.run('atlas/guarded-rule wrapped', wrappedCrash, {
  invalid: [
    {
      code: 'const first = 1;',
      errors: [
        {
          message: /^the outer failure\nwith a second line \(cause: Error: the root failure\)[^]* at .*guarded-rule\.test\.ts:\d+:\d+\) \(the rule/u,
        },
      ],
      name: 'a wrapped error reports its root, and the frame after a message of two lines',
    },
  ],
  valid: [],
});

ruleTester.run('atlas/guarded-rule sound', sound, {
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
