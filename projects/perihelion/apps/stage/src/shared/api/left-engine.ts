import { PROCESS_GRACE, runBoundedProcess, signalProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Number, Option, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long the system's process list is waited for before a program counts as running still.
 */
const LIST_DEADLINE = Duration.seconds(10);

/**
 * How often a program that was asked to end is looked for, until its grace is over.
 */
const END_CHECK_INTERVAL = Duration.millis(100);

/**
 * The switch of an engine program that nobody attends, which every unattended run passes.
 */
const UNATTENDED_SWITCH = '-AgentMode';

/**
 * An engine program that runs: its process, which leads a process group of its own, and the words of its command line.
 */
interface RunningEngine {
  readonly process: number;
  readonly words: readonly string[];
}

/**
 * The switch that marks an engine program with the turn on the engine line it runs in, which the engine passes over.
 * The program carries it from its start on, so it can be told whose it is where the command line that started it was
 * killed before it could note anything.
 */
export const turnSwitch = (turn: string) => {
  return `-EngineTurn=${turn}`;
};

/**
 * A line of the process list as the program it lists, none for a line of another form.
 */
const runningEngine = (line: string): Option.Option<RunningEngine> => {
  const words = pipe(line, String.split(' '), Array.filter(String.isNonEmpty));

  return pipe(
    Array.head(words),
    Option.flatMap(Number.parse),
    Option.map((process) => {
      return {
        process,
        words,
      };
    }),
  );
};

/**
 * The programs marked with a turn; none where the system's process list does not answer.
 */
const enginesOf = Effect.fnUntraced(
  function* (turn: string) {
    const { exitCode, stdout } = yield* runBoundedProcess(
      ChildProcess.make('ps', ['-axww', '-o', 'pid=,command='], {
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      }),
      LIST_DEADLINE,
    );

    if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return Option.none<readonly RunningEngine[]>();
    }

    return Option.some(
      pipe(
        String.split(stdout, '\n'),
        Array.map(runningEngine),
        Array.getSomes,
        Array.filter(({ words }) => {
          return Array.contains(words, turnSwitch(turn));
        }),
      ),
    );
  },
  Effect.orElseSucceed(Option.none<readonly RunningEngine[]>),
);

/**
 * Sends a signal to the group of a program, itself and what it started, and says whether the group is gone.
 */
const signalGroup = (engine: RunningEngine, signal: 'probe' | 'SIGKILL' | 'SIGTERM') => {
  return Effect.map(
    signalProcess({
      group: true,
      id: engine.process,
      signal,
    }),
    (outcome) => {
      return outcome === 'gone';
    },
  );
};

/**
 * Ends a program that nobody attends: asks it to, and kills it where it has not ended within a writer's grace, as one
 * that hangs while it crashes does not. A program a person may attend, the editor with work not saved or the game, is
 * left to that person.
 */
const endUnattended = Effect.fnUntraced(function* (engine: RunningEngine) {
  if (!Array.contains(engine.words, UNATTENDED_SWITCH)) {
    return;
  }

  yield* signalGroup(engine, 'SIGTERM');

  const ended = yield* signalGroup(engine, 'probe').pipe(
    Effect.delay(END_CHECK_INTERVAL),
    Effect.repeat({
      until: Function.identity<boolean>,
    }),
    Effect.timeoutOption(WRITE_GRACE),
  );

  if (Option.isNone(ended)) {
    yield* signalGroup(engine, 'SIGKILL');
  }
});

/**
 * Whether an engine program of a turn still ran, asked of a turn whose command line was killed: such a program goes on
 * without it, with the GPU, the memory and the ports it holds. Ends the ones that nobody attends on the way
 * ({@link endUnattended}). A program counts as running where the system's process list does not answer.
 */
export const isEngineLeftBy = Effect.fn('isEngineLeftBy')(function* (turn: string) {
  const engines = yield* enginesOf(turn);

  if (Option.isNone(engines)) {
    return true;
  }

  yield* Effect.forEach(engines.value, endUnattended, {
    concurrency: 'unbounded',
    discard: true,
  });

  return Array.isReadonlyArrayNonEmpty(engines.value);
});
