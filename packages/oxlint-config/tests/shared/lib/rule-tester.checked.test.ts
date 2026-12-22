import { assert, describe, it } from '@effect/vitest';
import { Array, Function, MutableRef } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { checked, type FailingRegistration } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule whose `plain` message has no placeholder.
 */
const rule = defineRule({
  create: Function.constant({}),
  meta: {
    messages: {
      plain: 'Rename it.',
    },
  },
});

/**
 * A case whose expected error gives data the `plain` message has no placeholder for.
 */
const UNUSED_DATA = {
  invalid: [
    {
      code: 'a',
      errors: [
        {
          data: {
            name: 'a',
          },
          messageId: 'plain',
        },
      ],
    },
  ],
  valid: [],
};

/**
 * A case that expects nothing it cannot have.
 */
const VALID = {
  invalid: [],
  valid: ['a'],
};

/**
 * A stand-in RuleTester and registration that record the rule names they were handed.
 */
const recordingTester = () => {
  const ran = MutableRef.make<readonly string[]>([]);
  const registered = MutableRef.make<readonly string[]>([]);

  /**
   * Records a run of the rule's cases.
   */
  const run = (ruleName: string) => {
    MutableRef.update(ran, Array.append(ruleName));
  };

  /**
   * Records a registered failing test.
   */
  const register: FailingRegistration = (ruleName) => {
    MutableRef.update(registered, Array.append(ruleName));
  };

  return {
    ran,
    register,
    registered,
    tester: {
      run,
    },
  };
};

describe('checked RuleTester', () => {
  it('registers a failing test instead of the cases when an expected error gives unused data', () => {
    const { ran, register, registered, tester } = recordingTester();

    checked(tester, register).run('rename', rule, UNUSED_DATA);

    assert.deepStrictEqual([MutableRef.get(ran), MutableRef.get(registered)], [[], ['rename']]);
  });

  it.each([
    {
      name: 'house/no-loops: arrays',
    },
    {
      name: 'house/no-loops (arrays)',
    },
    {
      name: 'house/no-loops arrays',
    },
  ])('registers a failing test that names the suite to write for a part of a house rule named "$name"', ({ name }) => {
    const { ran, tester } = recordingTester();
    const told = MutableRef.make('');

    checked(tester, (_, problems) => {
      MutableRef.set(told, Array.join(problems, '\n'));
    }).run(name, rule, VALID);

    assert.deepStrictEqual(MutableRef.get(ran), []);
    assert.include(MutableRef.get(told), `'${name}'`);
    assert.include(MutableRef.get(told), "'house/no-loops'");
  });

  it('runs the cases when every expected error uses its data', () => {
    const { ran, register, registered, tester } = recordingTester();

    checked(tester, register).run('rename', rule, {
      invalid: [
        {
          code: 'a',
          errors: [
            {
              messageId: 'plain',
            },
          ],
        },
      ],
      valid: [],
    });

    assert.deepStrictEqual([MutableRef.get(ran), MutableRef.get(registered)], [['rename'], []]);
  });

  it('registers a failing test instead of the cases when the rule names an Effect member that does not exist', () => {
    const { ran, register, registered, tester } = recordingTester();

    checked(tester, register, Function.constant("const BANNED = ['Effect.timeoutTo'];")).run('rename', rule, VALID);

    assert.deepStrictEqual([MutableRef.get(ran), MutableRef.get(registered)], [[], ['rename']]);
  });

  it('runs the cases when every quoted Effect member exists', () => {
    const { ran, register, registered, tester } = recordingTester();

    checked(tester, register, Function.constant("const BANNED = ['Effect.timeout'];")).run('rename', rule, VALID);

    assert.deepStrictEqual([MutableRef.get(ran), MutableRef.get(registered)], [['rename'], []]);
  });
});
