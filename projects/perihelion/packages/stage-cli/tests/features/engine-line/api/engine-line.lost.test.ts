import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { HANGING, LOST, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, Fiber, Function, Option, pipe, Ref, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { editorRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { StageProject } from '#src/shared/api/stage-project.ts';
import { filesIn } from '#tests/helpers/permit-requests.ts';
import { builtStageRoot, inStage, STAND_IN_ENGINE } from '#tests/helpers/stage-fixtures.ts';

/**
 * The mark of the turn an engine program was started in: the last word of its command line.
 */
const markIn = (processes: readonly StartedProcess[]) => {
  return pipe(
    Array.head(processes),
    Option.map(({ line }) => {
      return pipe(line, String.split(' '), Array.lastNonEmpty);
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * A spawner whose engine program ends as the answer says, and whose process list names that program as running still
 * where `isListed`; and the lines of the process list it was asked with.
 */
const spawnerOf = Effect.fnUntraced(function* (answer: ProcessAnswer, isListed: boolean) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const asked = yield* Ref.make<readonly StartedProcess[]>([]);
  const begun = yield* Deferred.make<void>();

  const spawner = ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      if (!ChildProcess.isStandardCommand(command) || command.command !== 'ps') {
        const handle = yield* scriptedSpawner(started, Function.constant(answer)).spawn(command);

        yield* Deferred.succeed(begun, undefined);

        return handle;
      }

      const mark = yield* Effect.map(Ref.get(started), markIn);
      const listed = isListed ? `4711 UnrealEditor ${mark}\n` : '4712 zsh\n';

      return yield* scriptedSpawner(asked, Function.constant(printing(listed))).spawn(command);
    }),
  );

  return {
    asked: Effect.map(Ref.get(asked), Array.length),
    begun: Deferred.await(begun),
    spawner,
  };
});

/**
 * Runs the editor in its turn on a line of its own, its program ending as the answer says, and stops the run where the
 * program hangs: how many files are left on the line, and how often the process list was asked.
 */
const leftAfter = Effect.fnUntraced(function* (answer: ProcessAnswer, isListed: boolean) {
  const project = yield* builtStageRoot;
  const { engineLine } = yield* StageProject.pipe(inStage(project));
  const { asked, begun, spawner } = yield* spawnerOf(answer, isListed);

  const run = Effect.flatMap(StageProject, (stageProject) => {
    return runAttended(editorRun(STAND_IN_ENGINE, stageProject));
  }).pipe(inStage(project), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

  const fiber = yield* Effect.forkChild(run);

  yield* begun;

  if (answer === HANGING) {
    yield* Fiber.interrupt(fiber);
  }

  yield* Fiber.await(fiber);

  const files = yield* filesIn(engineLine);

  return {
    asked: yield* asked,
    files: files.length,
  };
});

layer(NodeServices.layer)('The engine line after a run whose engine program may still run', (it) => {
  it.effect.each([
    {
      answer: LOST,
      expected: {
        asked: 1,
        files: 2,
      },
      how: 'its end was lost and it is on the process list still: the run keeps its place',
      isListed: true,
    },
    {
      answer: LOST,
      expected: {
        asked: 1,
        files: 0,
      },
      how: 'its end was lost and it is on the process list no more: the run leaves the line',
      isListed: false,
    },
    {
      answer: HANGING,
      expected: {
        asked: 1,
        files: 2,
      },
      how: 'the run was stopped and it is on the process list still, as one the system did not let the run end: the run keeps its place',
      isListed: true,
    },
    {
      answer: signalled('SIGKILL'),
      expected: {
        asked: 0,
        files: 0,
      },
      how: 'a signal ended it: the run leaves the line and asks nothing',
      isListed: true,
    },
  ])('where $how', ({ answer, expected, isListed }) => {
    return Effect.gen(function* () {
      const left = yield* leftAfter(answer, isListed);

      assert.deepStrictEqual(left, expected);
    });
  });
});
