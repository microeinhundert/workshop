import { noExitFailureAssertion } from '#src/app/lint/no-exit-failure-assertion.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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
  ],
  valid: [
    `${IMPORTS}assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));`,
    `${IMPORTS}assert.isTrue(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause));`,
    `${IMPORTS}assert.include(Exit.isFailure(exit) ? Cause.pretty(exit.cause) : '', 'exploded');`,
    `${IMPORTS}assert.isTrue(Exit.isSuccess(exit));`,
    `${IMPORTS}if (Exit.isFailure(exit)) { report(exit.cause); }`,
    `${IMPORTS}const failed = Exit.isFailure(exit);`,
    "import { Exit } from './exit.ts';\nimport { assert } from '@effect/vitest';\nassert.isTrue(Exit.isFailure(exit));",
  ],
});
