import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { EngineLineBusy } from '#src/shared/model/engine-line-failures.ts';
import { editorRun } from '#src/shared/model/engine-runs.ts';
import { leavePermit } from '#tests/helpers/permit-files.ts';
import { builtStageRoot, inStage, passingTools, STAND_IN_ENGINE } from '#tests/helpers/stage-fixtures.ts';

/**
 * Lets the forked run finish the file work the test clock does not wait for.
 */
const settle = TestClock.withLive(Effect.sleep(Duration.millis(100)));

/**
 * The editor's run of the stage project, once another process holds the engine line's permit.
 */
const editorBehindCapture = Effect.gen(function* () {
  const stageProject = yield* StageProject;
  const process = yield* ownProcessId;

  yield* leavePermit(stageProject.engineLine, 'the capture in /elsewhere', process);

  return yield* runEngineInTurn(editorRun(STAND_IN_ENGINE, stageProject));
});

layer(NodeServices.layer)('An engine run on a busy engine line', (it) => {
  it.effect('stops waiting after three hours with EngineLineBusy, naming the line and the runs ahead, and starts no engine', () => {
    return Effect.gen(function* () {
      const project = yield* builtStageRoot;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const { engineLine } = yield* StageProject.pipe(inStage(project));
      const waiting = yield* editorBehindCapture.pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, passingTools)), Effect.forkChild);

      yield* settle;
      yield* TestClock.adjust(Duration.hours(3));
      yield* settle;

      const failure = yield* Effect.flip(Fiber.join(waiting));
      const processes = yield* Ref.get(started);

      deepStrictEqual(
        failure,
        EngineLineBusy.make({
          message: `After 3h on the engine line in ${engineLine}, the editor stopped waiting: ahead of it is the capture in /elsewhere. Run it again once they have ended.`,
        }),
      );
      assert.deepStrictEqual(processes, []);
    });
  });
});
