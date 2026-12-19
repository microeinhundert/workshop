import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Predicate, Ref, String } from 'effect';
import { CliError, CliOutput, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { fixAndFormat, lintFixCommand } from '#scripts/lint-fix-command.ts';

/**
 * Runs the actual command with test arguments and platform services, with a formatter that never colors, so what it
 * prints is the same whatever terminal or `FORCE_COLOR` the tests run under.
 */
const runLintFix = (args: readonly string[]) => {
  return Command.runWith(lintFixCommand, {
    version: '0.0.0',
  })(args).pipe(
    Effect.provideService(
      CliOutput.Formatter,
      CliOutput.defaultFormatter({
        colors: false,
      }),
    ),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('the lint:fix command', (it) => {
  it.effect('prints its usage for --help, with the optional package argument and an example', () => {
    return Effect.gen(function* () {
      yield* runLintFix(['--help']);

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.include(help, 'lint:fix');
      assert.include(help, 'A package to fix, by package name');
      assert.include(help, 'npm run lint:fix -- @microeinhundert/effect-kit');
    });
  });

  it.effect(
    'fails with a PackageNotNamed message, printed as the command line error, for a folder name',
    () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runLintFix(['oxlint-config']));

        assert.strictEqual(failure._tag, 'PackageNotNamed');
        assert.isTrue(String.includes(failure.message, 'No linted package is named oxlint-config'));
        assert.strictEqual(failure[CliError.userMessage], failure.message);
        const errorLines = yield* TestConsole.errorLines;

        assert.include(Array.join(Array.filter(errorLines, Predicate.isString), '\n'), failure.message);
      });
    },
    60_000,
  );

  it.effect('formats after the fix passes and fixes again, so a fix that formatting made possible is applied', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make(Array.empty<string>());

      yield* fixAndFormat(Ref.update(calls, Array.append('fix')), Ref.update(calls, Array.append('format')));

      const recorded = yield* Ref.get(calls);

      assert.deepStrictEqual(recorded, ['fix', 'format', 'fix', 'format']);
    });
  });
});
