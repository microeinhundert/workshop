import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Predicate, String } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { lintRuleCommand } from '#scripts/lint-rule-command.ts';

/**
 * Runs the actual command with test arguments and platform services.
 */
const runLintRule = Command.runWith(lintRuleCommand, {
  version: '0.0.0',
});

layer(NodeServices.layer, {
  buildPerTest: true,
})('the lint:rule command', (it) => {
  it.effect('prints its usage for --help, with the arguments, the flag and an example', () => {
    return Effect.gen(function* () {
      yield* runLintRule(['--help']);

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.include(help, 'lint:rule');
      assert.include(help, 'rule-or-package');
      assert.include(help, 'FLAGS\n  --progress ');
      assert.include(help, 'npm run lint:rule -- no-throw no-loops @microeinhundert/effect-kit');
    });
  });

  it.effect('shows its help when no rule or package is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runLintRule([]));

      assert.strictEqual(failure._tag, 'ShowHelp');
    });
  });

  it.effect(
    'fails with a RuleNotNamed message that names a rule neither the plugin nor a package has',
    () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runLintRule(['no-such-rule', '@microeinhundert/oxlint-config']));

        assert.strictEqual(failure._tag, 'RuleNotNamed');
        assert.isTrue(String.includes(failure.message, 'no-such-rule'));
        assert.isTrue(String.includes(failure.message, 'Packages are named by package name'));
      });
    },
    120_000,
  );
});
