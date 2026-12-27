import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Inspectable, Option, pipe, Ref, Result, Runtime, Stdio } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import type { Diagnostic } from '#src/features/lint-runs/lib/lint-diagnostic.ts';
import { lintFailed, runPackageLint } from '#src/features/lint-runs/lib/package-lint.ts';
import { capturingStdio, spawnerFailingAfter } from '#tests/helpers/lint-spawner.ts';
import { CLEAN_REPORT, commandLine, lintEndingWith, lintPrinting } from '#tests/helpers/package-lint-runs.ts';

/**
 * A problem of a package at a line.
 */
const problemAt = (line: number): Diagnostic => {
  return {
    code: 'house(no-loops)',
    filename: 'src/a.ts',
    labels: [
      {
        span: {
          column: 3,
          line,
        },
      },
    ],
    message: 'No loops.',
  };
};

/**
 * The report of a package with the given problems.
 */
const reportOf = (...problems: readonly Diagnostic[]): string => {
  return Inspectable.toStringUnknown({
    diagnostics: problems,
  });
};

/**
 * The report of a package with three problems.
 */
const REPORT_OF_THREE = reportOf(problemAt(1), problemAt(2), problemAt(3));

/**
 * The report of a package with one problem.
 */
const REPORT_OF_ONE = reportOf(problemAt(2));

/**
 * The report of a package with one problem, as Oxlint prints it for a coding agent.
 */
const RELAYED_REPORT_OF_ONE = 'src/a.ts:2:3: error house(no-loops): No loops.\n';

/**
 * The report of a package with two problems, one of them a warning, as Oxlint prints it for a coding agent.
 */
const RELAYED_REPORT_OF_TWO = `${RELAYED_REPORT_OF_ONE}src/b c.ts:4:1: warning eslint(no-debugger): No debugger.\n`;

/**
 * How many passes a fix run makes at most, as the package's instructions say.
 */
const MOST_PASSES = 6;

/**
 * A fix pass that fixed every problem it met, and the lint that fixes nothing after it, given the report of that lint.
 * The pass itself reports nothing: Oxlint leaves out of the report of a fixing pass what the pass fixed, and does not
 * show there what the fixes made possible.
 */
const passLeaving = (report: string): readonly string[] => {
  return [CLEAN_REPORT, report];
};

/**
 * The reports of the lint before the passes and of every pass where two fixes keep undoing each other, so that every
 * pass fixes something.
 */
const ALTERNATING_REPORTS = [REPORT_OF_THREE, ...pipe([REPORT_OF_ONE, REPORT_OF_THREE], Array.replicate(MOST_PASSES), Array.flatten, Array.take(MOST_PASSES), Array.flatMap(passLeaving))];

describe('runPackageLint that fixes', () => {
  it.effect('lints before the first fix pass, after one that fixed something and once more to relay its report, never fixing', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintPrinting(0, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_ONE, ...passLeaving(CLEAN_REPORT), ''],
        terminal: false,
      });

      assert.deepStrictEqual(Array.map(commands, commandLine), [
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', '--fix', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', 'src/a.ts'],
      ]);
    });
  });

  it.effect('makes no fix pass where the lint before it finds nothing to fix', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.strictEqual(outcome._tag, 'Success');
      assert.strictEqual(commands.length, 2);
    });
  });

  it.effect('says how many problems the fixes removed and how many remain, counted in the report it relays', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, ...passLeaving(REPORT_OF_ONE), REPORT_OF_ONE, RELAYED_REPORT_OF_TWO],
        terminal: false,
      });

      assert.deepStrictEqual(lines, ['Lint fixed 1 problem(s); 2 remain.']);
    });
  });

  it.effect('prints no count for a report it cannot count', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_THREE, 'Failed to load configuration file'],
        terminal: false,
      });

      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('repeats the fix until a pass fixes nothing, and lints no more after that one', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintPrinting(1, ['--fix', '--fix-suggestions', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, ...passLeaving(reportOf(problemAt(2), problemAt(3))), ...passLeaving(REPORT_OF_ONE), REPORT_OF_ONE, RELAYED_REPORT_OF_ONE],
        terminal: false,
      });

      const lint = ['-f', 'json', 'src/a.ts'];
      const fix = ['-f', 'json', '--fix', '--fix-suggestions', 'src/a.ts'];

      assert.deepStrictEqual(Array.map(Array.map(commands, commandLine), Array.drop(5)), [lint, fix, lint, fix, lint, fix, ['src/a.ts']]);
    });
  });

  it.effect('goes on where a pass uncovered a problem that reads like the one it fixed, at the same place and as long', () => {
    return Effect.gen(function* () {
      const { commands, lines } = yield* lintPrinting(0, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_ONE, ...passLeaving(REPORT_OF_ONE), ...passLeaving(REPORT_OF_ONE), ...passLeaving(CLEAN_REPORT), ''],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, 8);
      assert.include(lines, 'Lint fixed 1 problem(s); 0 remain.');
      assert.deepStrictEqual(errorLines, []);
    });
  });

  it.effect('gives up on fixes that keep undoing each other after the last of its passes, and says so with what remains', () => {
    return Effect.gen(function* () {
      const { commands, lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [...ALTERNATING_REPORTS, RELAYED_REPORT_OF_ONE],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, 1 + 2 * MOST_PASSES + 1);
      assert.deepStrictEqual(lines, ['Lint fixed 2 problem(s); 1 remain.']);
      assert.deepStrictEqual(errorLines, ['The fixes did not settle in 6 passes: 1 problem(s) remain, and another fix run may change the files again. Fixes that undo each other are repaired by hand.', lintFailed(1)]);
    });
  });

  it.effect('says that the fixes did not settle where the lint after them cannot be counted either', () => {
    return Effect.gen(function* () {
      yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [...ALTERNATING_REPORTS, 'Failed to load configuration file'],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.include(errorLines[0], 'did not settle in 6 passes: how many problems remain is not known');
    });
  });

  it.effect('fails at once, with its error, where a fix pass cannot start', () => {
    return Effect.gen(function* () {
      const printed = yield* Ref.make('');
      const turns = yield* Ref.make(0);

      const failure = yield* runPackageLint(['--fix', 'src/a.ts']).pipe(
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, [REPORT_OF_THREE])),
        Effect.provideService(Stdio.Stdio, capturingStdio(printed, false)),
        Effect.flip,
      );

      const started = yield* Ref.get(turns);

      assert.strictEqual(failure._tag, 'PlatformError');
      assert.strictEqual(started, 2);
    });
  });

  it.effect.each([
    {
      printed: ['Failed to load configuration file'],
      which: 'a fix pass',
    },
    {
      printed: [CLEAN_REPORT, 'Failed to load configuration file'],
      which: 'the lint after a fix pass',
    },
  ])('fails at once, with the exit code 1 and what it printed, where $which prints no report', ({ printed }) => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, ...printed],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, printed.length + 1);
      assert.deepStrictEqual(Option.map(Result.getFailure(outcome), Runtime.getErrorExitCode), Option.some(1));
      assert.include(errorLines[0], 'A fix pass, or the lint after it, printed no report');
      assert.include(errorLines[0], 'Failed to load configuration file');
    });
  });
});
