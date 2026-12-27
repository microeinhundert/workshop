import { assert, describe, it } from '@effect/vitest';
import { assertExitFailure } from '@effect/vitest/utils';
import { printedText } from '@microeinhundert/test-kit';
import { Array, Cause, Config, Context, Effect, Exit, Inspectable, Layer, Option, Runtime, Schema, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { isUnreportedFailure, withFailureReport, withLayerFailureReport, withMessageReport } from '#src/app/cli/failure-report.ts';
import { StepFailed } from '#tests/helpers/stand-in-failures.ts';

/**
 * A service whose layer cannot be built, as one whose `make` reads a variable that is not set.
 */
class Broken extends Context.Service<Broken>()('@microeinhundert/kit-foundation/tests/app/cli/failure-report.test/Broken', {
  make: Effect.map(Config.String('DEMO_KIT_NEVER_SET'), (value) => {
    return {
      value,
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

/**
 * Runs the program with the step's failure reported as its message alone, and gives what it wrote to standard error.
 */
const reportOf = Effect.fn('reportOf')(function* <Failure>(program: Effect.Effect<void, Failure>) {
  yield* program.pipe(withMessageReport(Schema.is(StepFailed)), Effect.exit);

  return yield* TestConsole.errorLines;
});

/**
 * A failure as `Command.run` leaves one it has printed: marked as reported.
 */
const PRINTED = {
  message: 'printed already',
  [Runtime.errorReported]: false,
};

describe('Failure report', () => {
  it.effect('writes a defect to standard error as Effect prints a cause, and fails on', () => {
    return Effect.gen(function* () {
      const defect = new Error('the plan broke');
      const exit = yield* Effect.die(defect).pipe(withFailureReport, Effect.exit);
      const errors = yield* TestConsole.errorLines;

      assertExitFailure(exit, Cause.die(defect));
      assert.lengthOf(errors, 1);
      assert.include(Inspectable.toStringUnknown(errors[0]), 'the plan broke');
    });
  });

  it.effect('leaves a failure the command line printed alone, so it is not written twice', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.fail(PRINTED).pipe(withFailureReport, Effect.exit);
      const errors = yield* TestConsole.errorLines;

      assertExitFailure(exit, Cause.fail(PRINTED));
      assert.deepStrictEqual(errors, []);
    });
  });

  it.effect('writes nothing for a success or an interruption', () => {
    return Effect.gen(function* () {
      yield* Effect.succeed(1).pipe(withFailureReport);
      yield* Effect.interrupt.pipe(withFailureReport, Effect.exit);

      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errors, []);
    });
  });

  it.effect('writes the cause of a layer that cannot be built to standard error, and fails on', () => {
    return Effect.gen(function* () {
      const exit = yield* Broken.layer.pipe(withLayerFailureReport, Layer.build, Effect.scoped, Effect.exit);
      const errors = yield* TestConsole.errorLines;

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ConfigError'));
      assert.lengthOf(errors, 1);
      assert.include(Inspectable.toStringUnknown(errors[0]), 'DEMO_KIT_NEVER_SET');
    });
  });

  it.effect('writes nothing for a layer whose build is interrupted', () => {
    return Effect.gen(function* () {
      const exit = yield* Layer.effectDiscard(Effect.interrupt).pipe(withLayerFailureReport, Layer.build, Effect.scoped, Effect.exit);
      const errors = yield* TestConsole.errorLines;

      assert.isTrue(Exit.hasInterrupts(exit));
      assert.deepStrictEqual(errors, []);
    });
  });

  it('tells an unreported failure or defect from a printed failure and an interruption', () => {
    assert.deepStrictEqual(Array.map([Cause.fail('broke'), Cause.die('broke'), Cause.fail(PRINTED), Cause.interrupt()], isUnreportedFailure), [true, true, false, false]);
  });

  it.effect('writes a failure the predicate holds for as its message alone, without its stack', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(
        StepFailed.make({
          message: 'the step exited 1',
        }).pipe(Effect.fail),
      );

      assert.deepStrictEqual(lines, ['the step exited 1']);
    });
  });

  it.effect('writes any other failure as Effect prints a cause', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.die('the staging folder vanished'));

      assert.include(printedText(lines), 'the staging folder vanished');
    });
  });

  it.effect('writes nothing for an interruption', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.interrupt);

      assert.deepStrictEqual(lines, []);
    });
  });
});
