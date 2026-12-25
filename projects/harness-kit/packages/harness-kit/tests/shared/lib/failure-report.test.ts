import { assert, describe, it } from '@effect/vitest';
import { printedText } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import { CliError, TerminalCapabilities } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { withFailureReport } from '#src/shared/lib/failure-report.ts';
import { HookInputInvalid, HookRefused } from '#src/shared/model/hook-failures.ts';

/**
 * A terminal without colors, as a hook's standard error is.
 */
const PLAIN_TERMINAL = {
  canAnimate: false,
  canColor: false,
  canPrompt: false,
};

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

      assert.include(printedText(lines), 'stdin unavailable');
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

  it.effect('reports a refusal no command line printed as its message alone, as the command line does', () => {
    return Effect.gen(function* () {
      const refusal = HookRefused.make({
        message: 'Pushing is not allowed here.\nFix: Open a pull request instead.',
      });

      const lines = yield* reportOf(refusal.pipe(Effect.fail)).pipe(Effect.provideService(TerminalCapabilities.TerminalCapabilities, PLAIN_TERMINAL));

      assert.deepStrictEqual(lines, ['Pushing is not allowed here.\nFix: Open a pull request instead.']);
    });
  });

  it.effect('reports another failure with a user message under the command line’s ERROR heading', () => {
    return Effect.gen(function* () {
      const invalid = HookInputInvalid.make({
        message: 'The hook could not read its Claude Code payload.',
      });

      const lines = yield* reportOf(invalid.pipe(Effect.fail)).pipe(Effect.provideService(TerminalCapabilities.TerminalCapabilities, PLAIN_TERMINAL));

      assert.deepStrictEqual(lines, ['\nERROR\n  The hook could not read its Claude Code payload.']);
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
      assert.include(printedText(lines), 'config_reloaded');
    });
  });
});
