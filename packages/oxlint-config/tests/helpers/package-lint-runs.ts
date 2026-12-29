import { Effect, Function, Match, Number, Ref, Stdio, Tuple } from 'effect';
import { type ChildProcess, ChildProcessSpawner, type CommandLine } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { runPackageLint } from '#src/features/lint-runs/lib/package-lint.ts';
import { capturingStdio, finishedHandle } from '#tests/helpers/lint-spawner.ts';

/**
 * The executable and arguments of a command, or nothing for a pipeline of commands.
 */
export const commandLine = (command: ChildProcess.Command): readonly CommandLine.Word[] => {
  return Match.value(command).pipe(
    Match.tag('StandardCommand', (standard) => {
      return [standard.command, ...standard.args];
    }),
    Match.orElse(Function.constant<readonly CommandLine.Word[]>([])),
  );
};

/**
 * A spawner that records the command of every process it starts and ends each with
 * the given exit code, printing the output of its turn: the first output to the
 * first process, and the last output to every process after the last output's turn.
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
export const lintPrinting = Effect.fn('lintPrinting')(function* (exitCode: number, args: readonly string[], { outputs, terminal }: Printing) {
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
export const lintEndingWith = (exitCode: number, args: readonly string[], output: string) => {
  return lintPrinting(exitCode, args, {
    outputs: [output],
    terminal: false,
  });
};

/**
 * The report of a file that parses.
 */
export const CLEAN_REPORT = '{ "diagnostics": [] }';
