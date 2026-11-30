import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { withFailureReport } from '#src/shared/lib/failure-report.ts';

/**
 * What the program wrote to standard error after it ended with the given program's outcome.
 */
const reportOf = Effect.fn('reportOf')(function* <Failure>(program: Effect.Effect<void, Failure>) {
  yield* program.pipe(withFailureReport, Effect.exit);

  return yield* TestConsole.errorLines;
});

describe('Failure report', () => {
  it.effect('reports a defect on standard error', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.die('stdin unavailable'));

      assert.include(String(lines), 'stdin unavailable');
    });
  });

  it.effect('leaves a failure the command line printed itself to it', () => {
    return Effect.gen(function* () {
      const showHelp = CliError.ShowHelp.make({
        commandPath: ['harness-kit'],
        errors: [],
      });

      const lines = yield* reportOf(showHelp.pipe(Effect.fail));

      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('reports nothing for an interruption', () => {
    return Effect.gen(function* () {
      const lines = yield* reportOf(Effect.interrupt);

      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('sends the program’s logs to standard error', () => {
    return Effect.gen(function* () {
      yield* withFailureReport(Effect.logWarning('config_reloaded'));

      const lines = yield* TestConsole.errorLines;
      assert.include(String(lines), 'config_reloaded');
    });
  });
});
