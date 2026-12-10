import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { BuildFailed, withBuildFailureReport } from '#tooling/pack/build-failures.ts';

/**
 * What the step wrote to standard error when it ended with the given program's outcome.
 */
const reportOf = Effect.fn('reportOf')(function* <Failure>(program: Effect.Effect<void, Failure>) {
  yield* program.pipe(withBuildFailureReport, Effect.exit);

  return yield* TestConsole.errorLines;
});

describe('Build failure report', () => {
  it.effect('writes a failed build as its message alone, without the stack of the failure', () => {
    return Effect.gen(function* () {
      const failed = BuildFailed.make({
        message: 'the build exited 1 and wrote: vp pack found a cycle',
      });

      const lines = yield* reportOf(failed.pipe(Effect.fail));

      assert.deepStrictEqual(lines, ['the build exited 1 and wrote: vp pack found a cycle']);
    });
  });

  it.effect('writes any other failure as Effect prints a cause', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.die('npm vanished'));

      assert.include(String(lines), 'npm vanished');
    });
  });
});
