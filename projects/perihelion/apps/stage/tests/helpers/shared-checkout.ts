import { type ProcessAnswer, scriptedSpawner, type StartedProcess, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, pipe, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { stopOf } from '#tests/helpers/gated-file-system.ts';
import { argumentsOf, builtStageRoot, engineRoot, inStage, passingTools } from '#tests/helpers/stage-fixtures.ts';
import { type EngineWrites, stage } from '#tests/helpers/stage-runs.ts';

/**
 * A spawner whose processes answer as the answer says and are recorded in `started`, and whose first run of the engine
 * with the switch stands, once it started and wrote its files, until the test lets it on.
 */
const standingSpawner = Effect.fnUntraced(function* (started: Ref.Ref<readonly StartedProcess[]>, engineSwitch: string, answer: (line: string) => ProcessAnswer) {
  const firstRun = yield* stopOf;
  const hasStood = yield* Ref.make(false);
  const scripted = scriptedSpawner(started, answer);

  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      const handle = yield* scripted.spawn(command);

      if (Array.contains(argumentsOf(command), engineSwitch) && !(yield* Ref.getAndSet(hasStood, true))) {
        yield* firstRun.stand;
      }

      return handle;
    }),
  );

  return {
    firstRun,
    spawner,
  };
});

/**
 * Which engine programs a shared checkout's commands ran are told apart by: a part of each one's command line.
 */
const PROGRAM_MARKS = ['-run=PerihelionGenerate', '-game', 'UnrealEditor.app'];

/**
 * The engine programs among the processes, in order, each by its mark ({@link PROGRAM_MARKS}).
 */
const programsOf = (processes: readonly StartedProcess[]) => {
  return Array.getSomes(
    Array.map(processes, ({ line }) => {
      return Array.findFirst(PROGRAM_MARKS, (mark) => {
        return pipe(line, String.includes(mark));
      });
    }),
  );
};

/**
 * A built stand-in project in which several command lines run at once with one stand-in engine, whose first run with
 * the switch stands until the test lets it on (`firstRun`), every process passing where no other answer is given: the
 * project, the command line in it, given what its engine runs write, and the engine programs that ran.
 */
export const sharedCheckout = Effect.fnUntraced(function* (engineSwitch: string, answer: (line: string) => ProcessAnswer = passingTools) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const { firstRun, spawner } = yield* standingSpawner(started, engineSwitch, answer);

  /**
   * The command line run on the arguments in the project.
   */
  const run = (args: readonly string[], engineWrites: EngineWrites) => {
    return stage(args).pipe(
      engineWrites,
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
    );
  };

  return {
    firstRun,
    programs: Effect.map(Ref.get(started), programsOf),
    project,
    run,
  };
});
