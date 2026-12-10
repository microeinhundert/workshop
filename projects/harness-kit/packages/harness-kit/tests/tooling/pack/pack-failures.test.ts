import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { PackFailed, withBuildFailureReport } from '#tooling/pack/pack-failures.ts';

/**
 * What the build wrote to standard error when it ended with the given program's outcome.
 */
const reportOf = Effect.fn('reportOf')(function* <Failure>(program: Effect.Effect<void, Failure>) {
  yield* program.pipe(withBuildFailureReport, Effect.exit);

  return yield* TestConsole.errorLines;
});

describe('Build failure report', () => {
  it.effect('writes a failed step as its message alone, without the stack of the failure', () => {
    return Effect.gen(function* () {
      const failed = PackFailed.make({
        message: 'vp pack exited 1; its output is above.',
      });

      const lines = yield* reportOf(failed.pipe(Effect.fail));

      assert.deepStrictEqual(lines, ['vp pack exited 1; its output is above.']);
    });
  });

  it.effect('writes any other failure as Effect prints a cause', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.die('the staging folder vanished'));

      assert.include(String(lines), 'the staging folder vanished');
    });
  });

  it.effect('writes nothing for an interruption', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.interrupt);

      assert.deepStrictEqual(lines, []);
    });
  });
});
