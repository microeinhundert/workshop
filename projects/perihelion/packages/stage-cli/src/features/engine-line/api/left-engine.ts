import { DigitsNumberSchema, signalProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Option, pipe, Schema, String } from 'effect';

import { processList } from '#src/features/engine-line/api/process-list.ts';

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
 * The switch that marks an engine program with the turn on the engine line it runs in, which
 * the engine passes over. The program carries it from its start on, so it can be told whose
 * it is where the command line that started it was killed before it could note anything.
 */
export const turnSwitch = (turn: string) => {
  return `-EngineTurn=${turn}`;
};

/**
 * Reads the process id a line of the process list starts with, one of the ids a
 * program can have: 0 and 1 are the system's own, and a signal to their group
 * reaches the group of the command line itself, or every process of the person's.
 */
const decodeProcess = Schema.decodeOption(DigitsNumberSchema.check(Schema.isGreaterThan(1)));

/**
 * A line of the process list as the program it lists, none for a line of another form.
 */
const runningEngine = (line: string): Option.Option<RunningEngine> => {
  const words = pipe(line, String.split(' '), Array.filter(String.isNonEmpty));

  return pipe(
    Array.head(words),
    Option.flatMap(decodeProcess),
    Option.map((process) => {
      return {
        process,
        words,
      };
    }),
  );
};

/**
 * The programs marked with a turn, as the system's process list names them.
 */
const enginesOf = Effect.fnUntraced(function* (turn: string) {
  const printed = yield* processList(['-axww', '-o', 'pid=,command=']);

  return pipe(
    String.split(printed, '\n'),
    Array.map(runningEngine),
    Array.getSomes,
    Array.filter(({ words }) => {
      return Array.contains(words, turnSwitch(turn));
    }),
  );
});

/**
 * Sends a signal to the group of a program, itself and what it started, and says whether the group is gone. The id of a
 * program that was read ({@link decodeProcess}) can lead a group, so one that is refused is a defect.
 */
const signalGroup = (engine: RunningEngine, signal: 'probe' | 'SIGKILL' | 'SIGTERM') => {
  return signalProcess({
    group: true,
    id: engine.process,
    signal,
  }).pipe(
    Effect.orDie,
    Effect.map((outcome) => {
      return outcome === 'gone';
    }),
  );
};

/**
 * Ends a program that nobody attends: asks it to, and kills it where it has not ended
 * within a writer's grace, as one that hangs while it crashes does not. A program a
 * person may attend, the editor with work not saved or the game, is left to that person.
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
 * Whether an engine program of a turn still ran, asked of a turn whose command line was killed or did not see its
 * program end: such a program goes on without it, with the GPU, the memory and the ports it holds. Ends the ones that
 * nobody attends on the way ({@link endUnattended}). Fails with `ProcessListUnanswered` where the system's process list
 * does not answer; the caller counts the program as running then.
 */
export const isEngineLeftBy = Effect.fn('isEngineLeftBy')(function* (turn: string) {
  const engines = yield* enginesOf(turn);

  yield* Effect.forEach(engines, endUnattended, {
    concurrency: 'unbounded',
    discard: true,
  });

  return Array.isReadonlyArrayNonEmpty(engines);
});
