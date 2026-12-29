import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Inspectable, Option, Predicate, Ref, Runtime, String, Struct } from 'effect';
import { CliError, CliOutput, Command } from 'effect/cli';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { fixAndFormat, lintFixCommand } from '#src/app/cli/lint-fix-command.ts';
import { spawnerFailingAfter } from '#tests/helpers/lint-spawner.ts';

/**
 * The report of a lint that found one problem in each of the given files, in their order.
 */
const reportOf = (...files: readonly string[]) => {
  return Inspectable.toStringUnknown({
    diagnostics: Array.map(files, (filename) => {
      return {
        code: 'house(no-loops)',
        filename,
        labels: [],
        message: 'No loops.',
        severity: 'error',
      };
    }),
  });
};

/**
 * What the processes of a round print whose one pass fixes nothing: the lint
 * before it and the pass, which leaves out of its report what it fixed.
 */
const SETTLING = [reportOf('src/a.ts'), reportOf('src/a.ts')];

/**
 * What the processes of a round print whose fixes undo each other: the lint before the first pass, then six passes
 * that each fix what they met, with the lint after each. The last lint reports two problems.
 */
const UNDOING = [
  reportOf('src/a.ts'),
  ...Array.flatMap([['src/b.ts'], ['src/a.ts'], ['src/b.ts'], ['src/a.ts'], ['src/b.ts'], ['src/a.ts', 'src/b.ts']], (files) => {
    return [reportOf(), reportOf(...files)];
  }),
];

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

  it.effect('stops the passes once one fixes none of the problems of the lint before it, in whatever order Oxlint lists the files', () => {
    return Effect.gen(function* () {
      const turns = yield* Ref.make(0);
      // The lint before the pass, and the pass.
      const round = [reportOf('src/a.ts', 'src/b.ts'), reportOf('src/b.ts', 'src/a.ts')];
      // The lint that looks for files that do not parse, two rounds of the passes and the formatter, and the lint after
      // them: any further process fails to start, and the command with it.
      const outputs = [reportOf(), ...round, 'formatted', ...round, 'formatted', ''];

      yield* runLintFix(['@microeinhundert/effect-kit']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, outputs)));

      const started = yield* Ref.get(turns);

      assert.strictEqual(started, outputs.length);
    });
  });

  it.effect('fails once it printed what no fix could repair, naming the package', () => {
    return Effect.gen(function* () {
      const turns = yield* Ref.make(0);

      const outputs = [
        reportOf(),
        reportOf(),
        'formatted',
        reportOf(),
        'formatted',
        {
          problems: 'src/a.ts:1:1: error house(no-loops): No loops.',
        },
      ];

      const failure = yield* runLintFix(['@microeinhundert/effect-kit']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, outputs)), Effect.flip);
      const lines = yield* TestConsole.logLines;

      assert.strictEqual(failure._tag, 'ProblemsLeft');
      assert.strictEqual(Runtime.getErrorExitCode(failure), 1);
      assert.include(failure.message, '@microeinhundert/effect-kit');
      assert.deepStrictEqual(lines, ['--- still reported in @microeinhundert/effect-kit ---\nsrc/a.ts:1:1: error house(no-loops): No loops.']);
    });
  });

  it.effect.each([
    {
      failed: Option.some('ProblemsLeft'),
      rounds: [SETTLING, UNDOING],
      unsettled: ['@microeinhundert/effect-kit: The fixes did not settle in 6 passes: 2 problem(s) remain, and another fix run may change the files again. Fixes that undo each other are repaired by hand.'],
      when: 'names the package and what remains, and fails, where the fixes of the last round undo each other',
    },
    {
      failed: Option.none<string>(),
      rounds: [UNDOING, SETTLING],
      unsettled: [],
      when: 'says nothing where the fixes of the first round undo each other and the second settles',
    },
  ])('$when', ({ failed, rounds, unsettled }) => {
    return Effect.gen(function* () {
      const turns = yield* Ref.make(0);

      const outputs = [
        reportOf(),
        ...Array.flatMap(rounds, (round) => {
          return [...round, 'formatted'];
        }),
        '',
      ];

      const exit = yield* runLintFix(['@microeinhundert/effect-kit']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, outputs)), Effect.exit);
      const started = yield* Ref.get(turns);
      const errorLines = yield* TestConsole.errorLines;

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), failed);
      assert.strictEqual(started, outputs.length);
      assert.deepStrictEqual(Array.filter(Array.filter(errorLines, Predicate.isString), String.includes('did not settle')), unsettled);
    });
  });

  it.effect('fails with a pass that could not run, instead of formatting what it left, with an exit code that is not that of problems left', () => {
    return Effect.gen(function* () {
      const turns = yield* Ref.make(0);
      const failure = yield* runLintFix(['@microeinhundert/effect-kit']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, [reportOf()])), Effect.flip);
      const started = yield* Ref.get(turns);

      assert.include(failure.message, 'the tool could not be started');
      assert.strictEqual(Runtime.getErrorExitCode(failure), 2);
      assert.strictEqual(started, 2);
    });
  });

  it.effect('formats after the fix passes and fixes again, so a fix that formatting made possible is applied', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make(Array.empty<string>());

      yield* fixAndFormat(Ref.update(calls, Array.append('fix')), Ref.update(calls, Array.append('format')));

      const recorded = yield* Ref.get(calls);

      assert.deepStrictEqual(recorded, ['fix', 'format', 'fix', 'format']);
    });
  });
});
