import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';

import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';
import { CLEAN_RESULT_TEXT, withCapture, withGameLogFolder } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { logOf, OWN_RESULT_TEXT } from '#tests/helpers/game-logs.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

layer(NodeServices.layer)('Capture command, where no log is its own run’s alone', (it) => {
  it.effect('capture fails with EngineResultUnreadable, naming the logs it looked at, where none is its own run’s', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion.log': logOf({
              capture: 'front',
              lines: [],
              seed: 9,
            }),
            'Perihelion_2.log': logOf({
              capture: 'crane',
              lines: [],
              seed: 7,
            }),
          },
          result: yield* OWN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left no log in ${path.join(project, 'Saved/Logs/Perihelion')} of the run that names -AgentCapture=front, its command line and seed 7; it looked at Perihelion.log, Perihelion_2.log.`,
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineResultUnreadable where the game left no log at all', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {},
          result: yield* OWN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left no log in ${path.join(project, 'Saved/Logs/Perihelion')} of the run that names -AgentCapture=front, its command line and seed 7; it looked at no Perihelion*.log.`,
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineResultUnreadable, naming the cause, where a log of the folder cannot be read', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(['capture'], (effect) => {
        return withGameLogFolder('Perihelion_2.log')(
          withCapture({
            result: CLEAN_RESULT_TEXT,
          })(effect),
        );
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const logs = path.join(project, 'Saved/Logs/Perihelion');

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine's logs in ${logs} could not be read: BadResource: FileSystem.readFile (${logs}/Perihelion_2.log)`,
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineResultUnreadable, naming them, where more than one log could be its run’s and the result file gives nothing to tell them apart', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const ownRun = logOf({
        capture: 'front',
        lines: [],
        seed: 7,
      });

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion.log': ownRun,
            'Perihelion_2.log': ownRun,
          },
          result: CLEAN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left 2 logs in ${path.join(project, 'Saved/Logs/Perihelion')} that each could be the run that names -AgentCapture=front, so none is read: Perihelion.log, Perihelion_2.log.`,
          }),
        ),
      );
    });
  });
});
