import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Predicate, String } from 'effect';
import { CliError, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { lintFixCommand } from '#scripts/lint-fix-command.ts';

/**
 * Runs the actual command with test arguments and platform services.
 */
const runLintFix = Command.runWith(lintFixCommand, {
  version: '0.0.0',
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('the lint:fix command', (it) => {
  it.effect('prints its usage for --help, with the optional package argument and an example', () => {
    return Effect.gen(function* () {
      yield* runLintFix(['--help']);

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.include(help, 'lint:fix');
      assert.include(help, 'package');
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
      });
    },
    60_000,
  );
});
