import { NodeServices } from '@effect/platform-node';
import { assert, expectTypeOf, layer } from '@effect/vitest';
import { assertSome, assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { lostSpawner, type ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Option, Path, Ref, String, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { inEngineTurn } from '#src/features/engine-line/api/engine-line.ts';
import { type runAttended, type RunEnd, type runTool, runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { EngineRunFailed, EngineRunUnfinished } from '#src/features/engine-runs/model/engine-run-failures.ts';
import type { AttendedRun, ToolRun, UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { testRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { filesIn } from '#tests/helpers/permit-requests.ts';
import { builtStageRoot, inStage, passingTools, STAND_IN_ENGINE, withScriptedProcesses, withWrittenFiles } from '#tests/helpers/stage-fixtures.ts';

/**
 * The run of the Automation tests in the stage project, which clears its report folder.
 */
const testsOfStage = Effect.map(StageProject, (stageProject) => {
  return testRun(STAND_IN_ENGINE, stageProject, {
    prefix: Option.none(),
    testPart: Option.none(),
  });
});

/**
 * A stand-in engine that ends with exit code 3.
 */
const endingBadly = (): ProcessAnswer => {
  return {
    exitCode: 3,
    stderr: '',
    stdout: '',
  };
};

/**
 * A proof that passes on how the run ended.
 */
const asItEnded = (end: RunEnd) => {
  return Effect.succeed(end);
};

layer(NodeServices.layer)('Running the engine unattended', (it) => {
  it.effect('clears what an earlier run left before the engine starts, so that the proof meets only what this run wrote, still in its turn', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const project = yield* builtStageRoot;
      const { automationReport, engineLine } = yield* StageProject.pipe(inStage(project));

      yield* fileSystem.makeDirectory(automationReport, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(automationReport, 'earlier.json'), '{}');

      const run = Effect.flatMap(testsOfStage, (tests) => {
        return runUnattended(tests, () => {
          return Effect.all(
            {
              onLine: filesIn(engineLine),
              written: fileSystem.readDirectory(automationReport),
            },
            {
              concurrency: 1,
            },
          );
        });
      });

      const { result } = yield* run.pipe(
        inStage(project),
        (effect) => {
          return withWrittenFiles(effect, {
            filesOf: Function.constant([Tuple.make(automationReport, 'index.json')]),
            text: '{}',
          });
        },
        withScriptedProcesses,
      );

      const proven = yield* Effect.fromResult(result);
      const left = yield* filesIn(engineLine);

      assert.deepStrictEqual(proven.written, ['index.json']);
      assert.deepStrictEqual([proven.onLine.length, left.length], [2, 0]);
    });
  });

  it.effect('hands the proof how the engine ended and where its log and result file are, where it did not end with 0', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const run = Effect.flatMap(testsOfStage, (tests) => {
        return runUnattended(tests, asItEnded);
      });

      const { processes, result } = yield* withScriptedProcesses(run.pipe(inStage(project)), endingBadly);
      const { badEnd, files, title } = yield* Effect.fromResult(result);

      assertSome(
        badEnd,
        EngineRunFailed.make({
          exitCode: 3,
          message: 'The Automation tests ended with exit code 3',
        }),
      );
      assert.strictEqual(title, 'The Automation tests');
      assert.isTrue(
        Array.every(processes, ({ line }) => {
          return String.includes(line, `-ABSLOG=${files.log} -ResultFile=${files.result}`);
        }),
      );
    });
  });

  it.effect('asks for no proof where the end of the engine could not be observed, since it may still write', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const isAsked = yield* Ref.make(false);

      const failure = yield* Effect.flatMap(testsOfStage, (tests) => {
        return runUnattended(tests, () => {
          return Ref.set(isAsked, true);
        });
      }).pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, lostSpawner), Effect.flip);

      const wasAsked = yield* Ref.get(isAsked);

      deepStrictEqual(
        failure,
        EngineRunUnfinished.make({
          message: "The Automation tests started, but the run's end could not be observed, so it may still run: ChildProcess.exitCode failed with Unknown (the child was lost).",
        }),
      );
      assert.isFalse(wasAsked);
    });
  });

  it.effect('runs in the turn that is already its own, so that runs that belong together share one', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;

      const twice = Effect.flatMap(testsOfStage, (tests) => {
        const run = runUnattended(tests, Function.constant(Effect.void));

        return inEngineTurn(tests.title, Effect.andThen(run, run));
      });

      const { processes, result } = yield* withScriptedProcesses(twice.pipe(inStage(project)), passingTools);

      assertSuccess(result, undefined);
      assert.strictEqual(processes.length, 2);
    });
  });

  it('takes no other kind of run, and no other way of starting takes an unattended one', () => {
    expectTypeOf<Parameters<typeof runUnattended>[0]>().toEqualTypeOf<UnattendedRun>();
    expectTypeOf<Parameters<typeof runUnattended>['length']>().toEqualTypeOf<2>();
    expectTypeOf<Parameters<typeof runAttended>[0]>().toEqualTypeOf<AttendedRun>();
    expectTypeOf<Parameters<typeof runTool>[0]>().toEqualTypeOf<ToolRun>();
    expectTypeOf<UnattendedRun>().not.toExtend<AttendedRun | ToolRun>();
  });
});
