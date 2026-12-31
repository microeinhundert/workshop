import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { STAGE_PORT_VARIABLE } from '@microeinhundert/perihelion-stage-files';
import { forkUntilSleeping, HANGING, inRealTime, printedText, scriptedSpawner, type StartedProcess, temporaryDirectory, untilSleeping, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Layer, Option, pipe, Predicate, Record, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock, TestConsole } from 'effect/testing';

import { passingTools } from '#tests/helpers/scripted-processes.ts';
import { fetchedFrom, idOf } from '#tests/helpers/served-files.ts';
import { flagRefused, runStage, stage } from '#tests/helpers/stage-runs.ts';
import { engineRoot } from '#tests/helpers/stand-in-engine.ts';
import { builtStageRoot, inStage } from '#tests/helpers/stand-in-project.ts';

/**
 * How often the folder is looked at.
 */
const LOOK = Duration.seconds(1);

/**
 * A folder with one Score.
 */
const scoreFolder = temporaryDirectory({
  'scores/nightdrive.json': 'the score',
});

/**
 * Whether a command line starts the game.
 */
const isGame = String.includes(' -game ');

/**
 * How the stand-in processes answer: the game runs until it is stopped, every other program passes.
 */
const gameRunsOn = (line: string) => {
  if (isGame(line)) {
    return HANGING;
  }

  return passingTools();
};

/**
 * Whether one of the processes is the game.
 */
const startsGame = (processes: readonly StartedProcess[]) => {
  return Array.some(processes, ({ line }) => {
    return isGame(line);
  });
};

/**
 * The port the last process started was told the files of the Stage are at.
 */
const portOf = (processes: readonly StartedProcess[]) => {
  return pipe(
    Array.last(processes),
    Option.flatMap(({ env }) => {
      return Record.get(env.variables, STAGE_PORT_VARIABLE);
    }),
    Option.filter(Predicate.isString),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('Game command', (it) => {
  it.effect('serves a folder for as long as the game runs, and tells the game the port', () => {
    return Effect.gen(function* () {
      const engine = yield* engineRoot;
      const project = yield* builtStageRoot;
      const folder = yield* scoreFolder;
      const score = yield* idOf('the score');
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const running = yield* forkUntilSleeping(
        stage(['game', '--serve', folder]).pipe(
          inStage(project),
          withEnvironment({
            UNREAL_ENGINE_ROOT: engine,
          }),
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, gameRunsOn)),
        ),
        LOOK,
      );

      const processes = yield* Effect.andThen(Effect.yieldNow, Ref.get(started)).pipe(
        Effect.repeat({
          until: startsGame,
        }),
        inRealTime('starting the game'),
      );

      const port = yield* Effect.fromOption(portOf(processes));

      yield* TestClock.adjust(LOOK);
      yield* untilSleeping(running, LOOK);

      const during = yield* fetchedFrom(port, `/scores/${score}.json`);
      const printed = yield* Effect.map(TestConsole.logLines, printedText);

      yield* Fiber.interrupt(running);

      const after = yield* Effect.flip(fetchedFrom(port, `/scores/${score}.json`));

      assert.strictEqual(during, 'the score');
      assert.include(printed, `Serving ${folder} at http://127.0.0.1:${port}\n`);
      assert.strictEqual(after.reason._tag, 'TransportError');
    });
  });

  it.effect('serves nothing and names no port where it is given no folder', () => {
    return Effect.gen(function* () {
      const { processes } = yield* runStage(['game']);

      assert.isTrue(startsGame(processes));
      assert.isTrue(Option.isNone(portOf(processes)));
    });
  });

  it.effect('refuses a folder that is not there before the engine starts', () => {
    return Effect.gen(function* () {
      const { processes, result } = yield* runStage(['game', '--serve', 'no/such/folder']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'game'], {
          expected: 'Expected the path of a folder that is there',
          option: 'serve',
          value: 'no/such/folder',
        }),
      );
      assert.deepStrictEqual(processes, []);
    });
  });

  it.effect('refuses a folder with nothing to serve before the engine starts', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({});
      const { processes, result } = yield* runStage(['game', '--serve', folder]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ServedFolderEmpty');
      assert.isFalse(startsGame(processes));
    });
  });
});
