import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Predicate, String } from 'effect';
import { CliOutput, Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { lintRuleCommand, roughElapsed } from '#scripts/lint-rule-command.ts';

/**
 * Runs the actual command with test arguments and platform services, with a formatter that never colors, so what it
 * prints is the same whatever terminal or `FORCE_COLOR` the tests run under.
 */
const runLintRule = (args: readonly string[]) => {
  return Command.runWith(lintRuleCommand, {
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
})('the lint:rule command', (it) => {
  it.effect('prints its usage for --help, with the arguments, the flag and an example', () => {
    return Effect.gen(function* () {
      yield* runLintRule(['--help']);

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.include(help, 'lint:rule');
      assert.include(help, 'rule-or-package');
      assert.include(help, 'FLAGS\n  --quiet ');
      assert.include(help, 'npm run lint:rule -- no-throw no-loops @microeinhundert/effect-kit');
    });
  });

  it.effect('shows its help when no rule or package is named', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(runLintRule([]));

      const lines = yield* TestConsole.logLines;
      const help = Array.join(Array.filter(lines, Predicate.isString), '\n');

      assert.isTrue(Predicate.isTagged(failure, 'ShowHelp'));
      assert.isNotEmpty(Predicate.isTagged(failure, 'ShowHelp') ? failure.errors : []);
      assert.include(help, 'rule-or-package');

      const errorLines = yield* TestConsole.errorLines;

      assert.isNotEmpty(errorLines);
    });
  });

  it.effect(
    'prints a linting and a linted line per package to standard error without a flag',
    () => {
      return Effect.gen(function* () {
        yield* runLintRule(['no-throw', '@microeinhundert/git']);

        const errorLines = yield* TestConsole.errorLines;
        const progress = Array.join(Array.filter(errorLines, Predicate.isString), '\n');

        assert.include(progress, 'linting @microeinhundert/git...');
        // `it.effect` runs under the TestClock, which stands still, so `Effect.timed` measures exactly zero.
        assert.match(progress, /linted @microeinhundert\/git: \d+ report\(s\) in 0$/mu);
      });
    },
    120_000,
  );

  it('rounds the time a package took to a tenth of a second', () => {
    assert.strictEqual(roughElapsed(Duration.nanos(36_312_422_504n)), '36s 300ms');
  });

  it.effect(
    'prints no progress with --quiet, only the reports',
    () => {
      return Effect.gen(function* () {
        yield* runLintRule(['no-throw', '@microeinhundert/git', '--quiet']);

        const errorLines = yield* TestConsole.errorLines;
        const logLines = yield* TestConsole.logLines;

        assert.notInclude(Array.join(Array.filter(errorLines, Predicate.isString), '\n'), 'linting @microeinhundert/git...');
        assert.include(Array.join(Array.filter(logLines, Predicate.isString), '\n'), 'report(s) of house(no-throw)');
      });
    },
    120_000,
  );

  it.effect(
    'fails with a RuleNotNamed message, printed as the command line error, that names a rule neither the plugin nor a package has',
    () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(runLintRule(['no-such-rule', '@microeinhundert/oxlint-config']));

        assert.strictEqual(failure._tag, 'RuleNotNamed');
        assert.isTrue(String.includes(failure.message, 'no-such-rule'));
        assert.isTrue(String.includes(failure.message, 'Packages are named by package name'));
        const errorLines = yield* TestConsole.errorLines;

        assert.include(Array.join(Array.filter(errorLines, Predicate.isString), '\n'), failure.message);
      });
    },
    120_000,
  );
});
