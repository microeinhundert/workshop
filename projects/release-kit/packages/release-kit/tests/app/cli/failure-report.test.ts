import { assert, it } from '@effect/vitest';
import { Effect, Runtime } from 'effect';
import { TestConsole } from 'effect/testing';

import { withFailureReport } from '#src/app/cli/failure-report.ts';

/**
 * A failure as `Command.run` leaves one it has printed: marked as reported.
 */
const PRINTED = {
  message: 'printed already',
  [Runtime.errorReported]: false,
};

it.effect('writes a defect to standard error as Effect prints a cause, and fails on', () => {
  return Effect.gen(function* () {
    const exit = yield* Effect.die(new Error('the plan broke')).pipe(withFailureReport, Effect.exit);
    const errors = yield* TestConsole.errorLines;

    assert.strictEqual(exit._tag, 'Failure');
    assert.lengthOf(errors, 1);
    assert.include(String(errors[0]), 'the plan broke');
  });
});

it.effect('leaves a failure the command line printed alone, so it is not written twice', () => {
  return Effect.gen(function* () {
    const exit = yield* Effect.fail(PRINTED).pipe(withFailureReport, Effect.exit);

    const errors = yield* TestConsole.errorLines;

    assert.strictEqual(exit._tag, 'Failure');
    assert.deepStrictEqual(errors, []);
  });
});

it.effect('writes nothing for a success', () => {
  return Effect.gen(function* () {
    yield* Effect.succeed(1).pipe(withFailureReport);

    const errors = yield* TestConsole.errorLines;

    assert.deepStrictEqual(errors, []);
  });
});
