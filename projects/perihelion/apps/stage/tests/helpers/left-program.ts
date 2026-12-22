import { PROCESS_GRACE, randomToken, runProcess, signalProcess } from '@microeinhundert/effect-kit';
import { inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { Boolean, type Duration, Effect, Fiber, FileSystem, Function, Number, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * A stand-in engine program a killed command line left: the switches it carries beside the mark of its turn, the shell
 * commands it runs before it counts as started, none where none are given, and how long a test waits for it to start
 * and to end with its whole process group, as long as for any real exchange where nothing is given.
 */
interface LeftProgram {
  readonly before?: string;
  readonly endLimit?: Duration.Duration;
  readonly startLimit?: Duration.Duration;
  readonly switches: readonly string[];
}

/**
 * Runs the program in a turn, noting its process id in a file once it started, until a signal ends it: the signal's
 * name.
 */
const runUntilEnded = ({ before = '', switches }: LeftProgram, turn: string, note: string) => {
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
 * Whether a process is gone, or, of a group, whether every process of it is.
 */
const isGone = (id: number, group: boolean) => {
  return Effect.map(
    signalProcess({
      group,
      id,
      signal: 'probe',
    }),
    (outcome) => {
      return outcome === 'gone';
    },
  );
};

/**
 * Waits until a note is written, or fails the test where the program that writes it ended before or has not written it
 * within the limit.
 */
const noted = Effect.fnUntraced(function* <Failure>(note: string, fiber: Fiber.Fiber<string, Failure>, limit: Duration.Duration | undefined) {
  const fileSystem = yield* FileSystem.FileSystem;

  const written = Effect.repeat(fileSystem.exists(note), {
    until: Function.identity<boolean>,
  });

  const endedFirst = Effect.flatMap(Fiber.join(fiber), (signal) => {
    return Effect.die(`The stand-in engine program ended before it started, by ${signal}`);
  });

  yield* Effect.raceFirst(written, endedFirst).pipe(inRealTime('The start of the stand-in engine program', limit));

  return yield* fileSystem.readFileString(note);
});

/**
 * Starts a stand-in engine program that runs until it is ended, in a process of its own as the engine's do and in a
 * turn no other program of the host has, since the code under test signals every program of a turn it finds. Gives it
 * once it started: its `turn`, a name a request on the line could have; the `id` of its process, which leads a group of
 * its own; what ends it, by the name of the signal, once that whole group is gone (`ended`); and whether it still runs
 * (`isRunning`).
 */
export const leftProgram = Effect.fnUntraced(function* (program: LeftProgram) {
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory();
  const token = yield* randomToken;
  const turn = `000000000000000-${token}`;
  const fiber = yield* Effect.forkChild(runUntilEnded(program, turn, path.join(folder, 'process')));
  const text = yield* noted(path.join(folder, 'process'), fiber, program.startLimit);
  const id = pipe(text, String.trim, Number.parse, Option.getOrThrow);

  const groupEnded = Effect.yieldNow.pipe(
    Effect.andThen(isGone(id, true)),
    Effect.repeat({
      until: Function.identity<boolean>,
    }),
  );

  return {
    ended: Fiber.join(fiber).pipe(Effect.tap(groupEnded), inRealTime('The end of the stand-in engine program and its process group', program.endLimit)),
    id,
    isRunning: Effect.map(isGone(id, false), Boolean.not),
    turn,
  };
});
