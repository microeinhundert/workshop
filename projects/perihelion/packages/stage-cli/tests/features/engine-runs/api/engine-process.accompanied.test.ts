import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { exitStatusOf, hangingSpawnerAfter, scriptedSpawner, standInSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, FileSystem, Function, Option, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { runAccompanied } from '#src/features/engine-runs/api/engine-process.ts';
import { testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { passingTools, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';
import { argumentsOf } from '#tests/helpers/written-files.ts';

/**
 * The run of the Automation tests in the stage project, which stands for any run.
 */
const testsOfStage = Effect.map(StageProject, (stageProject) => {
  return testRun(STAND_IN_ENGINE, stageProject, {
    prefix: Option.none(),
    testPart: Option.none(),
  });
});

/**
 * A refusal of what is done beside the engine.
 */
const refusal = () => {
  return RemoteRequestFailed.make({
    message: 'The stage refused SetShow.',
  });
};

/**
 * A spawner whose engine runs until it is stopped, and says when it started and
 * when it was stopped; every other program, such as the `ps` of the engine line, passes.
 */
const endlessEngine = Effect.fnUntraced(function* (started: Deferred.Deferred<void>, isStopped: Ref.Ref<boolean>) {
  const startedOthers = yield* Ref.make<readonly StartedProcess[]>([]);
  const others = scriptedSpawner(startedOthers, passingTools);
  const engine = hangingSpawnerAfter(Deferred.succeed(started, undefined));
  const noteStop = Effect.addFinalizer(Function.constant(Ref.set(isStopped, true)));

  return ChildProcessSpawner.make((command) => {
    if (Array.contains(argumentsOf(command), '-AgentMode')) {
      return Effect.tap(engine.spawn(command), noteStop);
    }

    return others.spawn(command);
  });
});

/**
 * A spawner whose engine ends with 0 once the given moment has
 * come; every other program, such as the `ps` of the engine line, passes.
 */
const engineEndingAt = Effect.fnUntraced(function* (moment: Deferred.Deferred<void>) {
  const startedOthers = yield* Ref.make<readonly StartedProcess[]>([]);
  const others = scriptedSpawner(startedOthers, passingTools);
  const exitCode = Effect.as(Deferred.await(moment), ChildProcessSpawner.ExitCode(0));

  const engine = standInSpawner({
    exitCode,
    exitStatus: exitStatusOf(exitCode),
  });

  return ChildProcessSpawner.make((command) => {
    if (Array.contains(argumentsOf(command), '-AgentMode')) {
      return engine.spawn(command);
    }

    return others.spawn(command);
  });
});

layer(NodeServices.layer)('Running the engine accompanied', (it) => {
  it.effect('hands what is done beside the engine the files of the run, which the proof meets too', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const besideLog = yield* Ref.make('');
      const wasBeside = yield* Deferred.make<void>();
      const spawner = yield* engineEndingAt(wasBeside);
      const tests = yield* testsOfStage.pipe(inStage(project));

      const run = runAccompanied(
        tests,
        ({ log }) => {
          return Effect.andThen(Ref.set(besideLog, log), Deferred.succeed(wasBeside, undefined));
        },
        ({ files }) => {
          return Effect.succeed(files.log);
        },
      );

      const result = yield* run.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.result);
      const seen = yield* Ref.get(besideLog);

      assertSuccess(result, seen);
      assert.notStrictEqual(seen, '');
    });
  });

  it.effect('clears what an earlier run left before anything is done beside the engine', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const project = yield* builtStageRoot;
      const sawLeftover = yield* Ref.make(Option.none<boolean>());
      const wasBeside = yield* Deferred.make<void>();
      const spawner = yield* engineEndingAt(wasBeside);
      const tests = yield* testsOfStage.pipe(inStage(project));
      const leftover = `${project}/leftover.json`;

      yield* fileSystem.writeFileString(leftover, '{}');

      const run = runAccompanied(
        {
          ...tests,
          clears: [leftover],
        },
        () => {
          return Effect.flatMap(fileSystem.exists(leftover), (exists) => {
            return Effect.andThen(Ref.set(sawLeftover, Option.some(exists)), Deferred.succeed(wasBeside, undefined));
          });
        },
        Function.constant(Ref.get(sawLeftover)),
      );

      const result = yield* run.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.result);

      assertSuccess(result, Option.some(false));
    });
  });

  it.effect('stops the engine and fails with what failed beside it, asking for no proof', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const isAsked = yield* Ref.make(false);
      const isStopped = yield* Ref.make(false);
      const started = yield* Deferred.make<void>();
      const spawner = yield* endlessEngine(started, isStopped);
      const tests = yield* testsOfStage.pipe(inStage(project));

      const failure = yield* runAccompanied(tests, Function.constant(Effect.andThen(Deferred.await(started), Effect.failSync(refusal))), Function.constant(Ref.set(isAsked, true))).pipe(
        inStage(project),
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
        Effect.flip,
      );

      const wasStopped = yield* Ref.get(isStopped);
      const wasAsked = yield* Ref.get(isAsked);

      deepStrictEqual(failure, refusal());
      assert.deepStrictEqual([wasStopped, wasAsked], [true, false]);
    });
  });

  it.effect('ends what is still done beside the engine once the engine has ended', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const tests = yield* testsOfStage.pipe(inStage(project));

      const run = runAccompanied(tests, Function.constant(Effect.never), ({ title }) => {
        return Effect.succeed(title);
      });

      const { result } = yield* withScriptedProcesses(run.pipe(inStage(project)), passingTools);

      assertSuccess(result, 'The Automation tests');
    });
  });
});
