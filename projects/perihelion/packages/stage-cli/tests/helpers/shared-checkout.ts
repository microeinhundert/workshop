import { type ProcessAnswer, scriptedSpawner, type StartedProcess, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect, pipe, Predicate, Ref, String, Tuple } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { stopOf } from '#tests/helpers/gated-file-system.ts';
import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { type EngineWrites, stage } from '#tests/helpers/stage-runs.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';
import { argumentsOf } from '#tests/helpers/written-files.ts';

/**
 * A place the next run of the engine with a switch stands at, once it started and wrote its files.
 */
interface Stand {
  readonly engineSwitch: string;
  readonly stand: Effect.Effect<void>;
}

/**
 * Whether a stand is one for a run of the command.
 */
const isFor = (command: ChildProcess.Command) => {
  return ({ engineSwitch }: Stand) => {
    return Array.contains(argumentsOf(command), engineSwitch);
  };
};

/**
 * The spawner given, whose commands stand once they started where a stand
 * is asked for them, each stand taken by the first command it is for.
 */
const standingSpawner = (spawner: ChildProcessSpawner.ChildProcessSpawner['Service'], stands: Ref.Ref<readonly Stand[]>) => {
  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      const handle = yield* spawner.spawn(command);

      const own = yield* Ref.modify(stands, (asked) => {
        return Tuple.make(Array.filter(asked, isFor(command)), Array.filter(asked, Predicate.not(isFor(command))));
      });

      yield* Effect.forEach(
        own,
        ({ stand }) => {
          return stand;
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      return handle;
    }),
  );
};

/**
 * Has the next run of the engine with the switch stand, once it started and wrote its files, until the test lets it on.
 */
const standAtIn = (stands: Ref.Ref<readonly Stand[]>) => {
  return Effect.fnUntraced(function* (engineSwitch: string) {
    const { letOn, reached, stand } = yield* stopOf;

    yield* Ref.update(
      stands,
      Array.append({
        engineSwitch,
        stand,
      }),
    );

    return {
      letOn,
      reached,
    };
  });
};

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
 * A built stand-in project in which several command lines run at once with one stand-in engine, every process passing
 * where no other answer is given: the project, the command line in it, given what its engine runs write, what has the
 * next run of the engine with a switch stand until the test lets it on (`standAt`), and the engine programs that ran.
 */
export const sharedCheckout = Effect.fnUntraced(function* (answer: (line: string) => ProcessAnswer = passingTools) {
  const engine = yield* engineRoot;
  const project = yield* builtStageRoot;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const stands = yield* Ref.make<readonly Stand[]>([]);
  const spawner = standingSpawner(scriptedSpawner(started, answer), stands);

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
    programs: Effect.map(Ref.get(started), programsOf),
    project,
    run,
    standAt: standAtIn(stands),
  };
});
