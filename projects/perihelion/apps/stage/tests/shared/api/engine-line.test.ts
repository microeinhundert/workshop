import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { HANGING, scriptedSpawner, type StartedProcess, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Layer, pipe, Predicate, Ref, Result, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { builtStageRoot, engineRoot, inStage, passingTools } from '#tests/helpers/stage-fixtures.ts';
import { stage } from '#tests/helpers/stage-runs.ts';

/**
 * How the stand-in processes answer: the game runs until it is stopped, every other program passes.
 */
const gameRunsOn = (line: string) => {
  if (pipe(line, String.includes(' -game '))) {
    return HANGING;
  }

  return passingTools();
};

/**
 * The engine programs the commands started, in order: `-game` for the game, `UnrealEditor.app` for the editor.
 */
const enginePrograms = (processes: readonly StartedProcess[]) => {
  return Array.getSomes(
    Array.map(processes, ({ line }) => {
      return Array.findFirst(['-game', 'UnrealEditor.app'], (mark) => {
        return pipe(line, String.includes(mark));
      });
    }),
  );
};

/**
 * The command line run on the arguments in a built stand-in project with a stand-in engine, its processes answering as
 * {@link gameRunsOn} says and recorded in `started`.
 */
const inProject = (project: string, engine: string, started: Ref.Ref<readonly StartedProcess[]>) => {
  return (args: readonly string[]) => {
    return stage(args).pipe(
      inStage(project),
      withEnvironment({
        UNREAL_ENGINE_ROOT: engine,
      }),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, gameRunsOn)),
    );
  };
};

// A live clock, since the line is checked on its own timer, as two commands of the host run at once; a test console per
// case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('The engine line', (it) => {
  it.effect('lets one engine run of the host go at a time, telling the run that waits who is ahead of it', () => {
    return Effect.gen(function* () {
      const engine = yield* engineRoot;
      const project = yield* builtStageRoot;
      const started = yield* Ref.make<readonly StartedProcess[]>([]);
      const run = inProject(project, engine, started);
      const game = yield* Effect.forkChild(run(['game']));

      yield* Effect.sleep(Duration.millis(500));

      const editor = yield* Effect.forkChild(run(['editor']));

      yield* Effect.sleep(Duration.millis(500));

      const secondEditor = yield* Effect.forkChild(run(['editor']));

      yield* Effect.sleep(Duration.millis(500));

      const whileGame = yield* Ref.get(started);
      const told = yield* TestConsole.errorLines;

      yield* Fiber.interrupt(game);
      yield* Fiber.join(editor);
      yield* Fiber.join(secondEditor);

      const afterGame = yield* Ref.get(started);
      const toldAfter = yield* TestConsole.errorLines;

      const waited = pipe(toldAfter, Array.drop(2), Array.filterMap(Result.liftPredicate(Predicate.isString, Function.constVoid)), Array.map(String.replace(/\d+s/u, '<n>s')));

      assert.deepStrictEqual([enginePrograms(whileGame), enginePrograms(afterGame)], [['-game'], ['-game', 'UnrealEditor.app', 'UnrealEditor.app']]);
      assert.deepStrictEqual(told, [
        `Waiting for the engine line, which lets one engine run of the host go at a time: ahead of the editor is the game in ${project}.`,
        `Waiting for the engine line, which lets one engine run of the host go at a time: ahead of the editor are the game in ${project} and the editor in ${project}.`,
      ]);
      assert.deepStrictEqual(waited, ['The editor took its turn after <n>s.', 'The editor took its turn after <n>s.']);
    });
  });
});
