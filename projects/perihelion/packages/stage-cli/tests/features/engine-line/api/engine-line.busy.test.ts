import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping, inRealTime, printing, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Function, pipe, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { EngineLineBusy } from '#src/features/engine-line/model/engine-line-failures.ts';
import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { editorRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { gatedFileSystem, stopOf } from '#tests/helpers/gated-file-system.ts';
import { arrivingNow, leavePermit, livingProcess } from '#tests/helpers/permit-files.ts';
import { STAND_IN_ENGINE } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * How often a run that waits looks at the engine line.
 */
const CHECK_INTERVAL = Duration.seconds(2);

/**
 * How long a run waits on the engine line at most.
 */
const MAXIMUM_WAIT = Duration.hours(3);

/**
 * The editor's run of the stage project, once the given process, which is another, has its turn on the engine line.
 */
const editorBehindCapture = Effect.fnUntraced(function* (process: number) {
  const stageProject = yield* StageProject;

  const name = yield* arrivingNow;

  yield* leavePermit(stageProject.engineLine, {
    holder: 'the capture in /elsewhere',
    name,
    process,
  });

  return yield* runAttended(editorRun(STAND_IN_ENGINE, stageProject));
});

layer(NodeServices.layer)('An engine run on a busy engine line', (it) => {
  it.effect('stops waiting after three hours with EngineLineBusy, naming the line and the runs ahead, and starts no engine', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const { engineLine } = yield* StageProject.pipe(inStage(project));
      const living = yield* livingProcess;
      const editor = editorBehindCapture(living).pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(printing('Mon Dec 21 12:30:05 2026\n')))));
      const waiting = yield* forkUntilSleeping(editor, CHECK_INTERVAL);

      yield* TestClock.adjust(MAXIMUM_WAIT);

      const failure = yield* Effect.flip(Fiber.join(waiting));
      const processes = yield* Ref.get(started);

      deepStrictEqual(
        failure,
        EngineLineBusy.make({
          message: `After 3h on the engine line in ${engineLine}, the editor stopped waiting: ahead of it is the capture in /elsewhere. Run it again once they have ended.`,
        }),
      );
      // The looks ask the process list alone.
      assert.isTrue(
        Array.every(processes, ({ line }) => {
          return pipe(line, String.startsWith('ps '));
        }),
      );
    });
  });

  it.effect('stops waiting though its first look never ends, saying what hangs', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const { engineLine } = yield* StageProject.pipe(inStage(project));

      const { reached, stand } = yield* stopOf;

      const hanging = yield* gatedFileSystem((call, _path, made) => {
        if (call !== 'readFile') {
          return made;
        }

        return Effect.andThen(stand, made);
      });

      const living = yield* livingProcess;

      const waiting = yield* editorBehindCapture(living).pipe(inStage(project), Effect.provideService(FileSystem.FileSystem, hanging), (editor) => {
        return forkUntilSleeping(editor, MAXIMUM_WAIT);
      });

      yield* reached.pipe(inRealTime('The start of the first look'));
      yield* TestClock.adjust(MAXIMUM_WAIT);

      const failure = yield* Effect.flip(Fiber.join(waiting));

      deepStrictEqual(
        failure,
        EngineLineBusy.make({
          message: `After 3h the first look of the editor at the engine line in ${engineLine} had not ended: the folder or the system’s process list (ps) hangs. Run it again once both answer.`,
        }),
      );
    });
  });
});
