import { assert, describe, it } from '@effect/vitest';
import { Array, Data, Effect, Function, Match, Option, Ref, Result, Runtime, Sink, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner, type CommandLine } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { LINT_PASSED, lintFailed, runPackageLint } from '#src/shared/lib/package-lint.ts';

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
 * A spawner that records the command of every process it starts and ends each with the given exit code, printing nothing.
 */
const exitingSpawner = (commands: Ref.Ref<readonly ChildProcess.Command[]>, exitCode: number) => {
  return ChildProcessSpawner.make((command) => {
    return Effect.as(
      Ref.update(commands, (started) => {
        return [...started, command];
      }),
      ChildProcessSpawner.makeHandle({
        all: Stream.empty,
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exitCode)),
        exitStatus: Effect.succeed(
          Data.taggedEnum<ChildProcessSpawner.ExitStatus>().Exited({
            code: ChildProcessSpawner.ExitCode(exitCode),
          }),
        ),
        getInputFd: () => {
          return Sink.drain;
        },
        getOutputFd: () => {
          return Stream.empty;
        },
        isRunning: Effect.succeed(false),
        kill: () => {
          return Effect.void;
        },
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        stdout: Stream.empty,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

/**
 * Runs the package lint with the given arguments on a spawner that ends with the given exit code, and returns the
 * commands it started with the lines it printed.
 */
const lintEndingWith = Effect.fn('lintEndingWith')(function* (exitCode: number, args: readonly string[]) {
  const commands = yield* Ref.make<readonly ChildProcess.Command[]>([]);

  const outcome = yield* runPackageLint(args).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, exitingSpawner(commands, exitCode)), Effect.result);

  return {
    commands: yield* Ref.get(commands),
    lines: yield* TestConsole.logLines,
    outcome,
  };
});

describe('runPackageLint', () => {
  it.effect('runs Oxlint through the effect-tsgo wrapper with the given arguments', () => {
    return Effect.gen(function* () {
      const { commands } = yield* lintEndingWith(0, ['src/a.ts']);

      assert.deepStrictEqual(Array.map(commands, commandLine), [['npx', 'effect-tsgo', '--tsrs-lint', 'vp', 'lint', 'src/a.ts']]);
    });
  });

  it.effect('prints the one-line summary when the lint passes', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(0, []);

      assert.strictEqual(outcome._tag, 'Success');
      assert.deepStrictEqual(lines, [LINT_PASSED]);
    });
  });

  it.effect('prints the failure line to standard error and fails with the exit code when the lint reports problems', () => {
    return Effect.gen(function* () {
      const { lines, outcome } = yield* lintEndingWith(2, []);
      const errorLines = yield* TestConsole.errorLines;

      const failure = Result.getFailure(outcome);

      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(errorLines, [lintFailed(2)]);
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorExitCode), Option.some(2));
      assert.deepStrictEqual(Option.map(failure, Runtime.getErrorReported), Option.some(false));
    });
  });
});
