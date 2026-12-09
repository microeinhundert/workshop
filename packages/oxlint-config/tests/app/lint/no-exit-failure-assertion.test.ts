import { assert, describe, it } from '@effect/vitest';

import { noExitFailureAssertion } from '#src/app/lint/no-exit-failure-assertion.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The imports of a test file.
 */
const IMPORTS = "import { assert, expect } from '@effect/vitest';\nimport { Cause, Exit } from 'effect';\n";

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'exitFailureAssertion',
};

describe('house/no-exit-failure-assertion', () => {
  it('offers Exit.findErrorOption, which is none for a defect or an interruption', () => {
    assert.include(messageOf(noExitFailureAssertion, 'exitFailureAssertion'), '`Exit.findErrorOption(exit)`, which is `Option.none()` for a defect or an interruption');
  });

  ruleTester.run('house/no-exit-failure-assertion', noExitFailureAssertion, {
    invalid: [
      {
        code: `${IMPORTS}assert.isTrue(Exit.isFailure(exit));`,
        errors: [ERROR],
        name: 'assert.isTrue of Exit.isFailure',
      },
      {
        code: `${IMPORTS}assert.deepStrictEqual(Exit.isFailure(exit), true);`,
        errors: [ERROR],
        name: 'a comparison of Exit.isFailure with true',
      },
      {
        code: `${IMPORTS}assert(Exit.isFailure(exit));`,
        errors: [ERROR],
        name: 'assert called on its own',
      },
      {
        code: `${IMPORTS}expect(Exit.isFailure(exit)).toBe(true);`,
        errors: [ERROR],
        name: 'expect of Exit.isFailure',
      },
      {
        code: "import { assertTrue } from '@effect/vitest/utils';\nimport { Exit as E } from 'effect';\nassertTrue(E.isFailure(exit));",
        errors: [ERROR],
        name: 'the assertTrue helper and an aliased Exit',
      },
      {
        code: 'assert.isTrue(Exit.isFailure(exit));',
        errors: [ERROR],
        name: 'the globals of Vitest',
      },
      {
        code: `${IMPORTS}import { Array } from 'effect';\nassert.isTrue(Array.every(refused, Exit.isFailure));`,
        errors: [ERROR],
        name: 'Exit.isFailure passed point-free to Array.every',
      },
      {
        code: `${IMPORTS}import { Array } from 'effect';\nassert.isTrue(Array.some(exits, Exit.isFailure));`,
        errors: [ERROR],
        name: 'Exit.isFailure passed point-free to Array.some',
      },
      {
        code: `${IMPORTS}assert.strictEqual(Exit.isFailure(exit), true);`,
        errors: [ERROR],
        name: 'a strict comparison with true',
      },
      {
        code: `${IMPORTS}expect(Exit.isFailure(exit)).toBeTruthy();`,
        errors: [ERROR],
        name: 'expect of Exit.isFailure to be truthy',
      },
    ],
    valid: [
      {
        code: `${IMPORTS}assert.isFalse(Exit.isFailure(exit));`,
        name: 'assert.isFalse, which asserts a success',
      },
      {
        code: `${IMPORTS}assert.notOk(Exit.isFailure(exit));`,
        name: 'assert.notOk, which asserts a success',
      },
      {
        code: `${IMPORTS}assert.deepStrictEqual(Exit.isFailure(exit), false);`,
        name: 'a comparison with false',
      },
      {
        code: `${IMPORTS}assert.strictEqual(Exit.isFailure(exit), false);`,
        name: 'a strict comparison with false',
      },
      {
        code: `${IMPORTS}expect(Exit.isFailure(exit)).toBe(false);`,
        name: 'expect of Exit.isFailure to be false',
      },
      {
        code: `${IMPORTS}expect(Exit.isFailure(exit)).toBeFalsy();`,
        name: 'expect of Exit.isFailure to be falsy',
      },
      {
        code: `${IMPORTS}expect(Exit.isFailure(exit)).not.toBe(true);`,
        name: 'expect of Exit.isFailure not to be true',
      },
      {
        code: `${IMPORTS}import { Array } from 'effect';\nassert.isFalse(Array.some(exits, Exit.isFailure));`,
        name: 'a negated point-free Array.some',
      },
      {
        code: `${IMPORTS}import { Array } from 'effect';\nassert.isTrue(Array.every(exits, Exit.isSuccess));`,
        name: 'Exit.isSuccess passed point-free',
      },
      `${IMPORTS}assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));`,
      `${IMPORTS}assert.isTrue(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause));`,
      `${IMPORTS}assert.include(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '', 'exploded');`,
      `${IMPORTS}assert.isTrue(Exit.isSuccess(exit));`,
      `${IMPORTS}if (Exit.isFailure(exit)) { report(exit.cause); }`,
      `${IMPORTS}const failed = Exit.isFailure(exit);`,
      "import { Exit } from './exit.ts';\nimport { assert } from '@effect/vitest';\nassert.isTrue(Exit.isFailure(exit));",
    ],
  });
});
