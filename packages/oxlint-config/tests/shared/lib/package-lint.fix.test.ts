import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, pipe, Ref, Result, Runtime, Stdio } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { lintFailed, runPackageLint } from '#src/shared/lib/package-lint.ts';
import { capturingStdio, spawnerFailingAfter } from '#tests/helpers/lint-spawner.ts';
import { CLEAN_REPORT, commandLine, lintEndingWith, lintPrinting } from '#tests/helpers/package-lint-runs.ts';

/**
 * The report of a package with three problems.
 */
const REPORT_OF_THREE =
  '{ "diagnostics": [{ "code": "house(no-loops)", "message": "No loops.", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 2, "column": 3 } }] }, { "code": "house(no-loops)", "message": "No loops.", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 2, "column": 3 } }] }, { "code": "house(no-loops)", "message": "No loops.", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 2, "column": 3 } }] }] }';

/**
 * The report of a package with one problem.
 */
const REPORT_OF_ONE = '{ "diagnostics": [{ "code": "house(no-loops)", "message": "No loops.", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 2, "column": 3 } }] }] }';

/**
 * The report of a package with one problem, as Oxlint prints it for a coding agent.
 */
const RELAYED_REPORT_OF_ONE = 'src/a.ts:2:3: error house(no-loops): No loops.\n';

/**
 * The report of a package with two problems, one of them a warning, as Oxlint prints it for a coding agent.
 */
const RELAYED_REPORT_OF_TWO = `${RELAYED_REPORT_OF_ONE}src/b c.ts:4:1: warning eslint(no-debugger): No debugger.\n`;

/**
 * The last lines of the report of a package with two problems, one of them a warning, as Oxlint draws them on a
 * terminal.
 */
const DRAWN_REPORT_OF_TWO = '\u001B[31mFound 1 warning and 1 error.\u001B[0m\nFinished in 7ms on 1 file with 97 rules using 12 threads.\n';

/**
 * How many passes a fix run makes at most, as the package's instructions say.
 */
const MOST_PASSES = 6;

/**
 * The reports of a lint and of every fix pass after it where two fixes keep undoing each other, so that no pass leaves
 * the report of the one before.
 */
const ALTERNATING_REPORTS = pipe([REPORT_OF_THREE, REPORT_OF_ONE], Array.replicate(MOST_PASSES), Array.flatten, Array.take(MOST_PASSES + 1));

describe('runPackageLint that fixes', () => {
  it.effect('lints a file once before it fixes it and once after, both without fixing', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(Array.map(commands, commandLine), [
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', '--fix', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', 'src/a.ts'],
      ]);
    });
  });

  it.effect('says how many problems the fixes removed and how many remain, counted in the report it relays', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE, REPORT_OF_ONE, RELAYED_REPORT_OF_TWO],
        terminal: false,
      });

      assert.deepStrictEqual(lines, ['Lint fixed 1 problem(s); 2 remain.']);
    });
  });

  it.effect('counts the problems of a report drawn on a terminal', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE, REPORT_OF_ONE, DRAWN_REPORT_OF_TWO],
        terminal: true,
      });

      assert.deepStrictEqual(lines, ['Lint fixed 1 problem(s); 2 remain.']);
    });
  });

  it.effect('prints no count for a report it cannot count', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE, REPORT_OF_ONE, 'Failed to load configuration file'],
        terminal: false,
      });

      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('repeats the fix until its report stays as it was, since Oxlint drops a fix that overlaps another', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintPrinting(1, ['--fix', '--fix-suggestions', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE],
        terminal: false,
      });

      assert.deepStrictEqual(Array.map(Array.map(commands, commandLine), Array.drop(5)), [['-f', 'json', 'src/a.ts'], ['-f', 'json', '--fix', '--fix-suggestions', 'src/a.ts'], ['-f', 'json', '--fix', '--fix-suggestions', 'src/a.ts'], ['src/a.ts']]);
    });
  });

  it.effect('does not take a pass that left nothing for the last one, since its fixes may have made another problem', () => {
    return Effect.gen(function* () {
      const { commands, lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, CLEAN_REPORT, REPORT_OF_ONE, REPORT_OF_ONE, RELAYED_REPORT_OF_ONE],
        terminal: false,
      });

      assert.strictEqual(commands.length, 5);
      assert.deepStrictEqual(lines, ['Lint fixed 2 problem(s); 1 remain.']);
    });
  });

  it.effect('gives up on fixes that keep undoing each other after the last of its passes, and says so with what remains', () => {
    return Effect.gen(function* () {
      const { commands, lines } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [...ALTERNATING_REPORTS, RELAYED_REPORT_OF_ONE],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, ALTERNATING_REPORTS.length + 1);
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

  it.effect('fails at once, with the exit code 1 and what it printed, where a fix pass prints no report', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintPrinting(1, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, 'Failed to load configuration file'],
        terminal: false,
      });

      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, 2);
      assert.deepStrictEqual(Option.map(Result.getFailure(outcome), Runtime.getErrorExitCode), Option.some(1));
      assert.include(errorLines[0], 'A fix pass printed no report');
      assert.include(errorLines[0], 'Failed to load configuration file');
    });
  });
});
