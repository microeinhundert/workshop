import { assert, describe, it } from '@effect/vitest';
import { Array, Data, Effect, Function, Match, Option, Predicate, Ref, Result, Runtime, Sink, Stream, String } from 'effect';
import { type ChildProcess, ChildProcessSpawner, type CommandLine } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { fixRefused, LINT_PASSED, lintFailed, refuseUnparsable, runPackageLint } from '#src/shared/lib/package-lint.ts';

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
 * A spawner that records the command of every process it starts and ends each with the given exit code, printing nothing.
 */
const exitingSpawner = (commands: Ref.Ref<readonly ChildProcess.Command[]>, exitCode: number, output: string) => {
  const printed = Stream.make(new TextEncoder().encode(output));

  return ChildProcessSpawner.make((command) => {
    return Effect.as(
      Ref.update(commands, (started) => {
        return [...started, command];
      }),
      ChildProcessSpawner.makeHandle({
        all: printed,
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exitCode)),
        exitStatus: Effect.succeed(
          Data.taggedEnum<ChildProcessSpawner.ExitStatus>().Exited({
            code: ChildProcessSpawner.ExitCode(exitCode),
          }),
        ),
        getInputFd: Function.constant(Sink.drain),
        getOutputFd: Function.constant(Stream.empty),
        isRunning: Effect.succeed(false),
        kill: Function.constant(Effect.void),
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        stdout: printed,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

/**
 * Runs the package lint with the given arguments on a spawner that ends with the given exit code, and returns the
 * commands it started with the lines it printed.
 */
const lintEndingWith = Effect.fn('lintEndingWith')(function* (exitCode: number, args: readonly string[], output: string) {
  const commands = yield* Ref.make<readonly ChildProcess.Command[]>([]);

  const outcome = yield* runPackageLint(args).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, exitingSpawner(commands, exitCode, output)), Effect.result);

  return {
    commands: yield* Ref.get(commands),
    lines: yield* TestConsole.logLines,
    outcome,
  };
});

/**
 * The report of a file that parses.
 */
const CLEAN_REPORT = '{ "diagnostics": [] }';

/**
 * The report of a file with a syntax error: a diagnostic with no rule.
 */
const UNPARSABLE_REPORT = '{ "diagnostics": [{ "message": "Expected `)`", "severity": "error", "filename": "src/a.ts", "labels": [{ "span": { "offset": 1, "length": 1, "line": 21, "column": 4 } }] }] }';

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

  it.effect('lints a file once without fixing before it fixes it, and fixes it when the report holds no parse error', () => {
    return Effect.gen(function* () {
      const { commands, outcome } = yield* lintEndingWith(0, ['--fix', 'src/a.ts'], CLEAN_REPORT);

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(Array.map(commands, commandLine), [
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', 'src/a.ts'],
        ['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '--fix', 'src/a.ts'],
      ]);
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

      assert.deepStrictEqual(Array.map(commands, optionOf('stderr')), ['inherit', 'inherit']);
    });
  });

  describe('the guard lint:fix shares, refuseUnparsable', () => {
    /**
     * Runs the guard on a package at `/work/pkg` whose pre-check prints the given output, and returns the commands it
     * started with the outcome.
     */
    const refusal = Effect.fn('refusal')(function* (output: string) {
      const commands = yield* Ref.make<readonly ChildProcess.Command[]>([]);

      const outcome = yield* refuseUnparsable('/work/pkg', 'pkg', 'packages/pkg').pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, exitingSpawner(commands, 1, output)), Effect.result);

      return {
        commands: yield* Ref.get(commands),
        outcome,
      };
    });

    it.effect('lints the package directory without fixing, and passes a package whose files parse', () => {
      return Effect.gen(function* () {
        const { commands, outcome } = yield* refusal(CLEAN_REPORT);

        assert.strictEqual(outcome._tag, 'Success');
        assert.deepStrictEqual(Array.map(commands, commandLine), [['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', '-f', 'json', '.']]);
        assert.deepStrictEqual(Array.map(commands, optionOf('cwd')), ['/work/pkg']);
      });
    });

    it.effect('fails naming the file Oxlint could not parse, with its folder from the repository root', () => {
      return Effect.gen(function* () {
        const { outcome } = yield* refusal(UNPARSABLE_REPORT);
        const failure = Result.getFailure(outcome);

        assert.strictEqual(outcome._tag, 'Failure');
        assert.deepStrictEqual(
          Option.map(failure, (error) => {
            return error._tag;
          }),
          Option.some('LintRunFailed'),
        );
        assert.deepStrictEqual(
          Option.map(failure, (error) => {
            return String.includes(error.message, 'packages/pkg/src/a.ts:21:4');
          }),
          Option.some(true),
        );
      });
    });

    it.effect('fails with the undecodable output when the pre-check prints no report', () => {
      return Effect.gen(function* () {
        const { outcome } = yield* refusal('Failed to load configuration file');
        const failure = Result.getFailure(outcome);

        assert.deepStrictEqual(
          Option.map(failure, (error) => {
            return String.includes(error.message, 'Failed to load configuration file');
          }),
          Option.some(true),
        );
      });
    });
  });
});
