import { Array } from 'effect';

import { noExitFailureAssertion } from '#src/app/lint/no-exit-failure-assertion.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The imports of a test file.
 */
const IMPORTS =
  "import { assert, expect } from '@effect/vitest';\nimport { assertExitFailure, assertFailure, deepStrictEqual } from '@effect/vitest/utils';\nimport * as utils from '@effect/vitest/utils';\nimport { assertDies, inspect } from './causes.ts';\nimport { Array, Cause, Console, Effect, Exit, Option, Predicate, Result, Struct } from 'effect';\n";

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
      "const tag = Option.map(Exit.findErrorOption(exit), Struct.get('_tag')); assert.deepStrictEqual(tag, Option.some('ShowHelp'))",
      "const tagOf = (exit) => Option.map(Exit.findErrorOption(exit), ({ _tag }) => _tag); assert.deepStrictEqual(tagOf(exit), Option.some('ShowHelp'))",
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
      'const expected = true; assert.strictEqual(Exit.isFailure(exit), expected)',
      'const expected = false; assert.strictEqual(Exit.isSuccess(exit), expected)',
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
      "assert.strictEqual(word, 'ShowHelp')",
    ]),
    {
      code: `${IMPORTS}assert.strictEqual(Exit.isFailure(exit), row.fails); expect(Result.isFailure(read)).toBe(row.fails);`,
      name: 'a gap on purpose: a kind compared with what a row of a table expects, which may be a success',
    },
    {
      code: `${IMPORTS}import { failureTag } from '#tests/helpers/failures.ts'; assert.deepStrictEqual(failureTag(exit), Option.some('ShowHelp'));`,
      name: 'a gap on purpose: a tag an imported function reads, which may be any word',
    },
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
  invalid: rejected(
    'exitFailureAssertion',
    Array.map(
      [
        'console.log(exit.cause)',
        'Console.log(exit.cause)',
        'yield* Effect.logDebug(exit.cause)',
        'const { cause } = exit',
        'const seen = exit.cause; console.log(seen)',
        'exit.cause',
        'String(exit.cause)',
        'process.stdout.write(String(exit.cause))',
        'const later = () => exit.cause',
        'const later = () => exit.cause; later()',
        'const later = () => { return exit.cause; }; console.log(later())',
        'return exit.cause',
        'console.log(Exit.findErrorOption(exit))',
        'Array.forEach(exit.cause.reasons, (reason) => { console.log(reason); })',
        'console.log(inspect(exit.cause))',
        'const text = inspect(exit.cause); console.log(`cause: ${text}`)',
        'yield* Effect.logDebug(inspect(exit.cause))',
      ],
      narrowing,
    ),
  ),
  valid: accepted([
    ...Array.map(
      [
        'const cause = exit.cause; const died = Cause.hasDies(cause); assert.isTrue(died)',
        'const { cause } = exit; assert.isTrue(Cause.hasDies(cause))',
        'const expectDefect = (cause) => { assert.isTrue(Cause.hasDies(cause)); }; expectDefect(exit.cause)',
        'const later = () => exit.cause; assert.isTrue(Cause.hasDies(later()))',
        'function later() { return exit.cause; } assert.isTrue(Cause.hasDies(later()))',
        'Array.forEach(exit.cause.reasons, (reason) => { assert.isTrue(Cause.isDieReason(reason)); })',
        'exit.cause.reasons.forEach((reason) => { assert.isTrue(Cause.isDieReason(reason)); })',
        'deepStrictEqual(Exit.findErrorOption(exit), Option.some(refused))',
        'const failure = exit.pipe(Exit.findErrorOption, Option.getOrThrow); assert.include(failure.message, name)',
        'assertExitFailure(exit, Cause.die(1))',
        "utils.assertInclude(String(exit.cause), 'boom')",
        'utils.deepStrictEqual(exit.cause, Cause.die(1))',
        'assertDies(exit.cause)',
        'yield* assertDies(exit.cause)',
        'const text = inspect(exit.cause); assert.include(text, name)',
        'assert.isTrue(Array.every(exit.cause.reasons, Cause.isDieReason))',
        'deepStrictEqual(exit.cause, Cause.die(1))',
      ],
      narrowing,
    ),
    'const run = start(); assert(Exit.isFailure(run.exit)); assert.isTrue(Cause.hasDies(run.exit.cause))',
    'const causeOf = Effect.fnUntraced(function* (program) { const exit = yield* program; assert(Exit.isFailure(exit)); return exit.cause; }); const test = function* () { assert.isTrue(Cause.hasDies(yield* causeOf(first))); }',
    'export const causeOf = Effect.fnUntraced(function* (program) { const exit = yield* program; assert(Exit.isFailure(exit)); return exit.cause; })',
    'export function causeOf(exit) { assert(Exit.isFailure(exit)); return exit.cause; }',
    'const read = decode(1); assert.isTrue(Result.isFailure(read)); deepStrictEqual(Result.getFailure(read), Option.some(refused))',
    'const read = decode(1); assert.isTrue(Result.isFailure(read)); assertFailure(read, refused)',
    "const exit = run(program); assert.strictEqual(exit._tag, 'Failure'); assert.isTrue(Cause.hasDies(exit.cause))",
    "const failure = refused(); assert.strictEqual(failure._tag, 'ShowHelp'); assert.deepStrictEqual(failure.errors, [])",
  ]),
});
