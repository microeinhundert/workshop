import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Match, Number, Option, pipe, Predicate, Record, Ref, Result, Runtime, Stdio, String, Tuple } from 'effect';
import { type ChildProcess, ChildProcessSpawner, type CommandLine } from 'effect/process';
import { TestConsole } from 'effect/testing';

import type { LintRunFailed } from '#src/shared/lib/lint-run-failures.ts';
import { fixRefused, LINT_PASSED, lintFailed, refuseUnparsable, runPackageLint } from '#src/shared/lib/package-lint.ts';
import { unresolvedNamesNotice } from '#src/shared/lib/unresolved-names.ts';
import { capturingStdio, finishedHandle, spawnerFailingAfter } from '#tests/helpers/lint-spawner.ts';

/**
 * The executable and arguments of a command, or nothing for a pipeline of commands.
 */
const commandLine = (command: ChildProcess.Command): readonly CommandLine.Word[] => {
  return Match.value(command).pipe(
    Match.tag('StandardCommand', (standard) => {
      return [standard.command, ...standard.args];
    }),
    Match.orElse(Function.constant<readonly CommandLine.Word[]>([])),
  );
};

/**
 * A function that reads one option of a command, or nothing for a pipeline of commands.
 */
const optionOf = (option: 'cwd' | 'stderr') => {
  return (command: ChildProcess.Command): string | undefined => {
    return Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        const value: unknown = standard.options[option];

        return Option.getOrUndefined(Option.liftPredicate(value, Predicate.isString));
      }),
      Match.orElse(Function.constant(undefined)),
    );
  };
};

/**
 * The value a command sets for the given environment variable, or nothing for a command that does not set it.
 */
const environmentOf = (name: string) => {
  return (command: ChildProcess.Command): string | undefined => {
    return Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        return pipe(standard.options.env ?? {}, Record.get(name), Option.filter(Predicate.isString), Option.getOrUndefined);
      }),
      Match.orElse(Function.constant(undefined)),
    );
  };
};

/**
 * A spawner that records the command of every process it starts and ends each with the given exit code, printing the
 * output of its turn: the first output to the first process, and the last output to every process after the last
 * output's turn.
 */
const exitingSpawner = (commands: Ref.Ref<readonly ChildProcess.Command[]>, exitCode: number, outputs: readonly string[]) => {
  return ChildProcessSpawner.make((command) => {
    return Effect.map(
      Ref.modify(commands, (started) => {
        return Tuple.make(started.length, [...started, command]);
      }),
      (turn) => {
        return finishedHandle(exitCode, outputs[Number.min(turn, outputs.length - 1)] ?? '');
      },
    );
  });
};

/**
 * What a fake Oxlint prints to its standard output, and whether the lint's own standard output is a terminal.
 */
interface Printing {
  readonly outputs: readonly string[];
  readonly terminal: boolean;
}

/**
 * Runs the package lint with the given arguments on a spawner that ends with the given exit code and prints as given,
 * and returns the commands it started with the lines it printed and the text it wrote to standard output.
 */
const lintPrinting = Effect.fn('lintPrinting')(function* (exitCode: number, args: readonly string[], { outputs, terminal }: Printing) {
  const commands = yield* Ref.make<readonly ChildProcess.Command[]>([]);
  const printed = yield* Ref.make('');

  const outcome = yield* runPackageLint(args).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, exitingSpawner(commands, exitCode, outputs)), Effect.provideService(Stdio.Stdio, capturingStdio(printed, terminal)), Effect.result);

  return {
    commands: yield* Ref.get(commands),
    lines: yield* TestConsole.logLines,
    outcome,
    printed: yield* Ref.get(printed),
  };
});

/**
 * Runs the package lint as {@link lintPrinting} does, its standard output being no terminal.
 */
const lintEndingWith = (exitCode: number, args: readonly string[], output: string) => {
  return lintPrinting(exitCode, args, {
    outputs: [output],
    terminal: false,
  });
};

/**
 * The report of a file that parses.
 */
const CLEAN_REPORT = '{ "diagnostics": [] }';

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
 * How many passes a fix run makes at most, as the package's instructions say.
 */
const MOST_PASSES = 6;

/**
 * The reports of a lint and of every fix pass after it where two fixes keep undoing each other, so that no pass leaves
 * the report of the one before.
 */
const ALTERNATING_REPORTS = pipe([REPORT_OF_THREE, REPORT_OF_ONE], Array.replicate(MOST_PASSES), Array.flatten, Array.take(MOST_PASSES + 1));

/**
 * The report of a file with a syntax error: a diagnostic with no rule.
 */
const UNPARSABLE_REPORT = '{ "diagnostics": [{ "message": "Expected `)`", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 21, "column": 4 } }] }] }';

/**
 * A report in Oxlint's compact format that holds a name TypeScript cannot resolve and a type-aware report that follows
 * from it.
 */
const UNRESOLVED_REPORT = "src/a.ts:5:12: error typescript(TS2304): Cannot find name 'Effect'.\nsrc/a.ts:5:12: error typescript(no-unsafe-call): Unsafe call of a(n) `error` type typed value.\n";

/**
 * The outcome of the guard `lint:fix` shares over the given output of a package `pkg` in `packages/pkg`.
 */
const refusal = (output: string) => {
  return Effect.result(refuseUnparsable('pkg', 'packages/pkg', output));
};

/**
 * Asserts that the outcome failed with a message of the lint run of the package `pkg` that holds the given text.
 */
const assertFailedNaming = (outcome: Result.Result<void, LintRunFailed>, text: string) => {
  const message = Option.map(Result.getFailure(outcome), ({ message: printed }) => {
    return printed;
  });

  assert.deepStrictEqual(Option.map(message, String.startsWith('The lint run of pkg failed: ')), Option.some(true));
  assert.deepStrictEqual(Option.map(message, String.includes(text)), Option.some(true));
};

describe('runPackageLint', () => {
  it.effect('runs Oxlint through the effect-tsgo wrapper with the given arguments', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintEndingWith(0, ['src/a.ts'], '');

      assert.deepStrictEqual(Array.map(commands, commandLine), [['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', 'src/a.ts']]);
    });
  });

  it.effect('prints the one-line summary when the lint passes', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(0, [], '');

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(lines, [LINT_PASSED]);
    });
  });

  it.effect('prints the failure line to standard error and fails with the exit code when the lint reports problems', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(2, [], '');
      const errorLines = yield* TestConsole.errorLines;

      const failure = Result.getFailure(outcome);

      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(errorLines, [lintFailed(2)]);
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(2));
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorReported), Option.some(false));
    });
  });

  it.effect('writes the report of Oxlint to standard output unchanged', () => {
    return Effect.gen(function* () {
      const { printed } = yield* lintEndingWith(1, [], UNRESOLVED_REPORT);

      assert.strictEqual(printed, UNRESOLVED_REPORT);
    });
  });

  it.effect('names the names TypeScript cannot resolve after the report, before the failure line, as the cause to fix first', () => {
    return Effect.gen(function* () {
      yield* lintEndingWith(1, [], UNRESOLVED_REPORT);
      const errorLines = yield* TestConsole.errorLines;

      assert.deepStrictEqual(errorLines, [unresolvedNamesNotice(["src/a.ts:5:12: typescript(TS2304): Cannot find name 'Effect'."]), lintFailed(1)]);
    });
  });

  it.effect('asks Oxlint for colours only when its own standard output is a terminal, since Oxlint now writes to a pipe', () => {
    return Effect.gen(function* () {
      const piped = yield* lintEndingWith(0, [], '');

      const terminal = yield* lintPrinting(0, [], {
        outputs: [''],
        terminal: true,
      });

      assert.deepStrictEqual(Array.map([...piped.commands, ...terminal.commands], environmentOf('FORCE_COLOR')), [undefined, '1']);
    });
  });

  it.effect('lints a file once without fixing before it fixes it, and fixes it when the report holds no parse error', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(Array.map(commands, commandLine), [
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', '--fix', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '--fix', 'src/a.ts'],
      ]);
    });
  });

  it.effect('says how many problems a fix run fixed and how many remain, from the reports before and after', () => {
    return Effect.gen(function* () {
      const { lines } = yield* lintPrinting(0, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE],
        terminal: false,
      });

      assert.deepStrictEqual(lines, ['Lint fixed 2 problem(s); 1 remain.', LINT_PASSED]);
    });
  });

  it.effect('repeats the fix until its report stays as it was, since Oxlint drops a fix that overlaps another', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintPrinting(0, ['--fix', 'src/a.ts'], {
        outputs: [REPORT_OF_THREE, REPORT_OF_ONE],
        terminal: false,
      });

      assert.deepStrictEqual(Array.map(Array.map(commands, commandLine), Array.drop(5)), [
        ['-f', 'json', 'src/a.ts'],
        ['-f', 'json', '--fix', 'src/a.ts'],
        ['-f', 'json', '--fix', 'src/a.ts'],
        ['--fix', 'src/a.ts'],
      ]);
    });
  });

  it.effect('gives up on fixes that keep undoing each other after the last of its passes, and counts what remains with a lint of its own', () => {
    return Effect.gen(function* () {
      const { commands, lines } = yield* lintPrinting(0, ['--fix', 'src/a.ts'], {
        outputs: [...ALTERNATING_REPORTS, '', REPORT_OF_ONE],
        terminal: false,
      });

      const [relayed, counting] = Array.takeRight(Array.map(commands, commandLine), 2);

      assert.strictEqual(commands.length, ALTERNATING_REPORTS.length + 2);
      assert.deepStrictEqual(relayed, ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '--fix', 'src/a.ts']);
      assert.deepStrictEqual(counting, ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts']);
      assert.deepStrictEqual(lines, ['Lint fixed 2 problem(s); 1 remain.', LINT_PASSED]);
    });
  });

  it.effect('prints no count, and does not fail the run whose fixes are written, when the lint after the fix cannot start', () => {
    return Effect.gen(function* () {
      const printed = yield* Ref.make('');
      const turns = yield* Ref.make(0);

      // The lint before the fix, passes that never settle and the relayed run.
      const outputs = [...ALTERNATING_REPORTS, ''];

      const outcome = yield* runPackageLint(['--fix', 'src/a.ts']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerFailingAfter(turns, outputs)), Effect.provideService(Stdio.Stdio, capturingStdio(printed, false)), Effect.result);

      const lines = yield* TestConsole.logLines;

      assert.strictEqual(outcome._tag, 'Success');
      assert.notInclude(Array.join(Array.filter(lines, Predicate.isString), '\n'), 'Lint fixed');
    });
  });

  it.effect('refuses to fix when the report holds a diagnostic without a rule, a file Oxlint could not parse', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(1, ['--fix', '--fix-suggestions', 'src/a.ts'], UNPARSABLE_REPORT);
      const errorLines = yield* TestConsole.errorLines;

      assert.strictEqual(commands.length, 1);
      assert.strictEqual(outcome._tag, 'Failure');
      const failure = Result.getFailure(outcome);

      assert.deepStrictEqual(errorLines, [fixRefused(['src/a.ts:21:4'])]);
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(1));
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorReported), Option.some(false));
    });
  });

  it.effect('refuses to fix, with the exit code 1 and the undecodable output in its message, when the pre-check prints no report', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(1, ['--fix', 'src/a.ts'], 'Failed to load configuration file');
      const errorLines = yield* TestConsole.errorLines;
      const failure = Result.getFailure(outcome);

      assert.strictEqual(commands.length, 1);
      assert.strictEqual(outcome._tag, 'Failure');
      assert.strictEqual(errorLines.length, 1);
      assert.include(errorLines[0], 'Failed to load configuration file');
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(1));
    });
  });

  it.effect('lets the pre-check print its standard error, so the reason it printed no report stays visible', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.deepStrictEqual(Array.map(commands, optionOf('stderr')), ['inherit', 'inherit', 'inherit']);
    });
  });

  describe('the guard lint:fix shares, refuseUnparsable', () => {
    it.effect('passes a package whose files parse', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal(CLEAN_REPORT);

        assert.strictEqual(outcome._tag, 'Success');
      });
    });

    it.effect('fails naming the package and the file Oxlint could not parse, with its folder from the repository root', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal(UNPARSABLE_REPORT);

        assertFailedNaming(outcome, 'packages/pkg/src/a.ts:21:4');
      });
    });

    it.effect('fails naming the package, with the undecodable output, when the pre-check prints no report', () => {
      return Effect.gen(function* () {
        const outcome = yield* refusal('Failed to load configuration file');

        assertFailedNaming(outcome, 'Failed to load configuration file');
      });
    });
  });
});
