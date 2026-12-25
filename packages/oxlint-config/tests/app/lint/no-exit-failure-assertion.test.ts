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
      {
        code: `${IMPORTS}import { Result } from 'effect';\nassert.isTrue(Result.isFailure(read));`,
        errors: [
          {
            message:
              '`Result.isFailure` holds for every failure, so this assertion cannot tell the refusal meant from another one. Assert the failure itself: `assertFailure(result, expected)` of `@effect/vitest/utils`, or the part of it the test means, read with `Result.getFailure(result)` or, from an effect, `Effect.flip`.',
          },
        ],
        name: 'assert.isTrue of Result.isFailure',
      },
      {
        code: `${IMPORTS}import { Schema } from 'effect';\nassert.isTrue(Schema.isSchemaError(failure));`,
        errors: [
          {
            message: '`Schema.isSchemaError` holds for every refusal of every codec, so this assertion cannot tell the refusal meant from another one. Assert what it says: `assert.include(failure.message, …)`, which names the key and what was expected of it.',
          },
        ],
        name: 'assert.isTrue of Schema.isSchemaError',
      },
      {
        code: "import { assertFailure } from '@effect/vitest/utils';\nimport { Result, Schema } from 'effect';\nassertFailure(Result.mapError(result, Schema.isSchemaError), true);",
        errors: [
          {
            messageId: 'schemaErrorAssertion',
          },
        ],
        name: 'Schema.isSchemaError as the mapper of an asserted failure',
      },
      {
        code: "import { assertFailure } from '@effect/vitest/utils';\nimport { Result, Schema } from 'effect';\nassertFailure(result.pipe(Result.mapError(Schema.isSchemaError)), true);",
        errors: [
          {
            messageId: 'schemaErrorAssertion',
          },
        ],
        name: 'the mapper in a pipe',
      },
      {
        code: `${IMPORTS}assert.strictEqual(failure._tag, 'ShowHelp');`,
        errors: [
          {
            message:
              '`ShowHelp` is the failure of every refused command line, so this assertion cannot tell the refusal meant from another one. Assert its `errors`, or the whole failure with `deepStrictEqual` of `@effect/vitest/utils` against `CliError.ShowHelp.make({ commandPath, errors })`.',
          },
        ],
        name: 'a refused command line asserted by its tag',
      },
    ],
    valid: [
      {
        code: `${IMPORTS}const exit = run(program); assert(Exit.isFailure(exit)); assert.isTrue(Cause.hasDies(exit.cause));`,
        name: 'an Exit narrowed to the cause the test then reads',
      },
      {
        code: `${IMPORTS}assert.notStrictEqual(failure._tag, 'ShowHelp');`,
        name: 'a failure that is no refused command line',
      },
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
      {
        code: `${IMPORTS}import { Result } from 'effect';\nassert.isFalse(Result.isFailure(read));`,
        name: 'assert.isFalse of Result.isFailure, which asserts a success',
      },
      {
        code: `${IMPORTS}import { Result } from 'effect';\nassert.isTrue(Result.isSuccess(read));`,
        name: 'assert.isTrue of Result.isSuccess',
      },
      {
        code: "import { assert } from '@effect/vitest';\nimport { assertTrue } from '@effect/vitest/utils';\nimport { Result } from 'effect';\nconst decoded = decode({}); assertTrue(Result.isFailure(decoded)); assert.include(decoded.failure.message, 'alow');",
        name: 'a Result narrowed to the failure the test then reads',
      },
      {
        code: `${IMPORTS}import { Schema } from 'effect';\nconst failure = refusalOf({}); assert.isTrue(Schema.isSchemaError(failure)); assert.include(failure.message, 'alow');`,
        name: 'a SchemaError whose message the test reads too',
      },
      {
        code: `${IMPORTS}assert.strictEqual(failure._tag, 'ConfigNotFound');`,
        name: 'the tag of a failure of one meaning',
      },
      {
        code: `${IMPORTS}assert.deepStrictEqual([failure._tag, failure.errors], ['ShowHelp', []]);`,
        name: 'the tag of a refused command line beside its errors',
      },
      {
        code: "import { assertFailure } from '@effect/vitest/utils';\nimport { Result } from 'effect';\nassertFailure(Result.mapError(result, messageOf), 'Expected a number');",
        name: 'a failure mapped to its message',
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
