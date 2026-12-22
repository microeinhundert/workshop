import { Array } from 'effect';

import { noExitFailureAssertion } from '#src/app/lint/no-exit-failure-assertion.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The imports of a test file.
 */
const IMPORTS = "import { assert, expect } from '@effect/vitest';\nimport { deepStrictEqual } from '@effect/vitest/utils';\nimport { Array, Cause, Console, Effect, Exit, Option, Predicate, Result } from 'effect';\n";

/**
 * One rejected case per piece of code, each with the message it earns.
 */
const rejected = (messageId: string, codes: readonly string[]) => {
  return Array.map(codes, (code) => {
    return {
      code: `${IMPORTS}${code};`,
      errors: [
        {
          messageId,
        },
      ],
      name: code,
    };
  });
};

/**
 * One accepted case per piece of code.
 */
const accepted = (codes: readonly string[]) => {
  return Array.map(codes, (code) => {
    return {
      code: `${IMPORTS}${code};`,
      name: code,
    };
  });
};

/**
 * A test that narrows an `Exit` to its failure and then goes on as given.
 */
const narrowing = (rest: string): string => {
  return `const test = function* () { const exit = yield* program; assert(Exit.isFailure(exit)); ${rest}; }`;
};

ruleTester.run('house/no-exit-failure-assertion', noExitFailureAssertion, {
  invalid: [
    ...rejected('showHelpAssertion', [
      "expect(failure._tag).toBe('ShowHelp')",
      "assert.propertyVal(failure, '_tag', 'ShowHelp')",
      "assert.deepStrictEqual(tag, Option.some('ShowHelp'))",
      "assert.isTrue(failure._tag === 'ShowHelp')",
      "assert.isTrue(Predicate.isTagged(failure, 'ShowHelp'))",
    ]),
    ...rejected('exitFailureAssertion', [
      'const failed = Exit.isFailure(exit); assert.isTrue(failed)',
      'assert.isFalse(Exit.isSuccess(exit))',
      'assert.isTrue(!Exit.isSuccess(exit))',
      'assert.strictEqual(Exit.isSuccess(exit), false)',
      'expect(Exit.isSuccess(exit)).toBe(false)',
      'expect(Exit.isFailure(exit)).not.toBe(false)',
      'assert.isFalse(Array.every(exits, Exit.isSuccess))',
    ]),
    ...rejected('resultFailureAssertion', ['assert.isFalse(Result.isSuccess(read))']),
    ...rejected('failureTagAssertion', [
      "assert.isTrue(run.exit._tag === 'Failure')",
      "assert.isFalse(exit._tag !== 'Failure')",
      "assert.notStrictEqual(exit._tag, 'Success')",
      "assert.propertyVal(exit, '_tag', 'Failure')",
      "expect(exit._tag).toBe('Failure')",
      "const tag = exit._tag; assert.strictEqual(tag, 'Failure')",
      "assert.isTrue(Predicate.isTagged(exit, 'Failure'))",
    ]),
    {
      code: `${IMPORTS}assert.strictEqual(exit._tag, 'Failure');`,
      errors: [
        {
          message:
            '`Failure` is the tag of every failed `Exit` and `Result`, one of a defect or an interruption included, so this assertion cannot tell the failure meant from another one. Assert the failure itself, or the part of it the test means: `Exit.findErrorOption(exit)` or `Result.getFailure(result)`; for a defect or an interruption, `Cause.hasDies` or `Cause.hasInterruptsOnly` of `exit.cause`.',
        },
      ],
      name: 'the tag of a failure',
    },
  ],
  valid: [
    ...accepted([
      "assert.strictEqual(exit._tag, 'Success')",
      "assert.notStrictEqual(exit._tag, 'Failure')",
      "assert.isFalse(exit._tag === 'Failure')",
      'expect(Exit.isSuccess(exit)).not.toBe(false)',
      'assert.isTrue(!Exit.isFailure(exit))',
      "assert.strictEqual(word, 'Failure')",
      "assert.include(output, 'ShowHelp')",
    ]),
    {
      code: `${IMPORTS}let failed = Exit.isFailure(exit); assert.isTrue(failed);`,
      name: 'a gap on purpose: a test of a kind held by a let, which may hold another by then',
    },
    {
      code: `${IMPORTS}const { _tag } = exit; assert.strictEqual(_tag, 'Failure');`,
      name: 'a gap on purpose: a tag taken out of its value',
    },
    {
      code: `${IMPORTS}if (Exit.isSuccess(exit)) { assert.fail('it passed'); }`,
      name: 'a gap on purpose: a branch that fails the test, whose condition the rule does not read',
    },
  ],
});

// The kinds that only narrow a value, for an assertion of its failure or for none.
ruleTester.run('house/no-exit-failure-assertion', noExitFailureAssertion, {
  invalid: rejected('exitFailureAssertion', Array.map(['console.log(exit.cause)', 'Console.log(exit.cause)', 'yield* Effect.logDebug(exit.cause)', 'const { cause } = exit', 'const seen = exit.cause; console.log(seen)', 'exit.cause'], narrowing)),
  valid: accepted([
    ...Array.map(
      [
        'const cause = exit.cause; const died = Cause.hasDies(cause); assert.isTrue(died)',
        'const { cause } = exit; assert.isTrue(Cause.hasDies(cause))',
        'expectDefect(exit.cause)',
        'return exit.cause',
        'assert.isTrue(Array.every(exit.cause.reasons, Cause.isDieReason))',
        'deepStrictEqual(exit.cause, Cause.die(1))',
      ],
      narrowing,
    ),
    'const run = start(); assert(Exit.isFailure(run.exit)); assert.isTrue(Cause.hasDies(run.exit.cause))',
    "const exit = run(program); assert.strictEqual(exit._tag, 'Failure'); assert.isTrue(Cause.hasDies(exit.cause))",
    "const failure = refused(); assert.strictEqual(failure._tag, 'ShowHelp'); assert.deepStrictEqual(failure.errors, [])",
  ]),
});
