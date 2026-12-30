import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Option, pipe, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { besideOthers, inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { runAttended, runTool, runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { buildRun, editorRun, testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { passingTools, withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * What the turn is called that the runs share.
 */
const TURN = 'The shared turn';

/**
 * The run of the Automation tests in the stage project, which stands for any unattended run.
 */
const testsOfStage = Effect.map(StageProject, (stageProject) => {
  return testRun(STAND_IN_ENGINE, stageProject, {
    prefix: Option.none(),
    testPart: Option.none(),
  });
});

/**
 * Time in which a run beside another would start its engine, if nothing kept it from that.
 *
 * Live clock: a run clears and creates real files before its engine starts, which the test clock does not move on.
 */
const realWork = Duration.millis(50).pipe(Effect.sleep, TestClock.withLive);

/**
 * How many engine programs that nobody attends have started.
 */
const enginesStarted = (started: Ref.Ref<readonly StartedProcess[]>) => {
  return Effect.map(Ref.get(started), (processes) => {
    return pipe(
      processes,
      Array.filter(({ line }) => {
        return String.includes(line, '-AgentMode');
      }),
      Array.length,
    );
  });
};

layer(NodeServices.layer)('Engine programs inside a turn', (it) => {
  it.effect('runs unattended in the turn that is already its own, so that runs that belong together share one', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const twice = Effect.flatMap(testsOfStage, (tests) => {
        const run = runUnattended(tests, Function.constant(Effect.void));

        return inEngineTurn(TURN, Effect.andThen(run, run));
      });

      const { processes, result } = yield* withScriptedProcesses(twice.pipe(inStage(project)), passingTools);

      assertSuccess(result, undefined);
      assert.strictEqual(processes.length, 2);
    });
  });

  it.effect('runs attended in the turn that is already its own, instead of waiting for it to end', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const attended = Effect.flatMap(StageProject, (stageProject) => {
        return inEngineTurn(TURN, runAttended(editorRun(STAND_IN_ENGINE, stageProject)));
      });

      const { processes, result } = yield* withScriptedProcesses(attended.pipe(inStage(project)), passingTools);

      assertSuccess(result, undefined);
      assert.strictEqual(processes.length, 1);
    });
  });

  it.effect('starts the second of two runs side by side only once the first is proven, since both use the same files', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const sideBySide = Effect.flatMap(testsOfStage, (tests) => {
        const run = runUnattended(tests, Function.constant(Effect.andThen(realWork, enginesStarted(started))));

        return inEngineTurn(
          TURN,
          Effect.all([run, run], {
            concurrency: 'unbounded',
          }),
        );
      });

      const startedByProof = yield* sideBySide.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, passingTools)));

      assert.deepStrictEqual(startedByProof, [1, 2]);
    });
  });

  it.effect('runs those side by side that say they share no file, both started before either is proven', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const sideBySide = Effect.flatMap(testsOfStage, (tests) => {
        const run = besideOthers(runUnattended(tests, Function.constant(Effect.andThen(realWork, enginesStarted(started)))));

        return inEngineTurn(
          TURN,
          Effect.all([run, run], {
            concurrency: 'unbounded',
          }),
        );
      });

      const startedByProof = yield* sideBySide.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, passingTools)));

      assert.deepStrictEqual(startedByProof, [2, 2]);
    });
  });

  it.effect('lets the proof of a run start another in the same turn', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const nested = Effect.flatMap(testsOfStage, (tests) => {
        const run = runUnattended(tests, Function.constant(Effect.void));

        return inEngineTurn(TURN, runUnattended(tests, Function.constant(run)));
      });

      const { processes, result } = yield* withScriptedProcesses(nested.pipe(inStage(project)), passingTools);

      assertSuccess(result, undefined);
      assert.strictEqual(processes.length, 2);
    });
  });

  it.effect('starts a tool as it does outside one, with no switch of the engine line', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const build = Effect.map(StageProject, (stageProject) => {
        return buildRun(STAND_IN_ENGINE, stageProject);
      });

      const { args, command } = yield* build.pipe(inStage(project));

      const inTurn = Effect.flatMap(build, (run) => {
        return inEngineTurn(TURN, runTool(run));
      });

      const { processes, result } = yield* withScriptedProcesses(inTurn.pipe(inStage(project)), passingTools);

      assertSuccess(result, undefined);
      assert.deepStrictEqual(
        Array.map(processes, ({ line }) => {
          return line;
        }),
        [Array.join([command, ...args], ' ')],
      );
    });
  });
});
