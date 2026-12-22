import { PROCESS_GRACE, runProcess, signalProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Fiber, FileSystem, Function, Number, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * A stand-in engine program a killed command line left: the switches it carries beside the mark of its turn, the name
 * of that turn, and the shell commands it runs before it counts as started, none where none are given.
 */
interface LeftProgram {
  readonly before?: string;
  readonly switches: readonly string[];
  readonly turn: string;
}

/**
 * Runs the program, which notes its process id in a file once it started, until a signal ends it: the signal's name.
 */
const runUntilEnded = ({ before = '', switches, turn }: LeftProgram, note: string) => {
  return runProcess(
    ChildProcess.make('sh', ['-c', `${before} echo $$ > '${note}.new'; mv '${note}.new' '${note}'; while :; do sleep 0.1; done`, 'UnrealEditor', ...switches, `-EngineTurn=${turn}`], {
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.as('no signal'),
    Effect.catchTag('ProcessSignalled', ({ signal }) => {
      return Effect.succeed<string>(signal);
    }),
  );
};

/**
 * Whether a process runs.
 */
const isRunning = (id: number) => {
  return Effect.map(
    signalProcess({
      group: false,
      id,
      signal: 'probe',
    }),
    (outcome) => {
      return outcome !== 'gone';
    },
  );
};

/**
 * Starts a stand-in engine program that runs until it is ended, in a process of its own as the engine's do, and gives
 * it once it started: what ends it, by the name of the signal (`ended`), and whether it still runs (`isRunning`).
 */
export const leftProgram = Effect.fnUntraced(function* (program: LeftProgram) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const note = path.join(folder, 'process');
  const fiber = yield* Effect.forkChild(runUntilEnded(program, note));

  yield* Effect.repeat(fileSystem.exists(note), {
    until: Function.identity<boolean>,
  });

  const text = yield* fileSystem.readFileString(note);

  return {
    ended: Fiber.join(fiber),
    isRunning: pipe(text, String.trim, Number.parse, Option.getOrThrow, isRunning),
  };
});
