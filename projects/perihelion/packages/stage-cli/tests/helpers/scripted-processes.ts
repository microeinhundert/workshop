import { failing, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * How the stand-in processes answer by default: Xcode and its
 * Metal toolchain pass, and every engine program ends with 0.
 */
export const passingTools = Function.constant(printing(''));

/**
 * Answers as {@link passingTools} does but for the program a command line starts
 * with, which fails with exit code 1, printing the given text to standard error.
 */
export const failingTool = (program: string, stderr: string) => {
  return (line: string): ProcessAnswer => {
    if (String.startsWith(line, `${program} `)) {
      return failing(stderr);
    }

    return passingTools();
  };
};

/**
 * Runs an effect with a scripted spawner that answers as `answer`
 * says, and returns what it started with the effect's result.
 */
export const withScriptedProcesses = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>, answer: (line: string) => ProcessAnswer = passingTools) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const result = yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)), Effect.result);
  const processes = yield* Ref.get(started);

  return {
    processes,
    result,
  };
});

/**
 * The command lines of the processes started.
 */
export const linesOf = (processes: readonly StartedProcess[]) => {
  return Array.map(processes, ({ line }) => {
    return line;
  });
};
