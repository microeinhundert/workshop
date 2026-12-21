import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { CLEAN_RESULT_TEXT, withCapture } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { logOf, OWN_RESULT_TEXT } from '#tests/helpers/game-logs.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The engine's warning that it drew its default material in place of the lasers' material, which failed to compile.
 */
const LASER_FALLBACK = '[2026.12.21-09.14.09:204][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform METAL_SM6, Default Material will be used in game.';

/**
 * What a capture that names no flag fails with where the engine drew its default material for the lasers.
 */
const LASER_FALLBACK_FAILURE = asPrinted(
  EngineRunUnclean.make({
    message: "The capture drew the engine's grey default material in place of 1 material that did not compile: /Game/Generated/Materials/Laser.Laser.",
  }),
);

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command, reading the log of its own run', (it) => {
  it.effect('capture reads its own run’s log, not that of another capture of the same name and seed (as -AgentSeed= fixes it) at another View, which warns of a fallback', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion.log': logOf({
              capture: 'front',
              lines: [LASER_FALLBACK],
              seed: 7,
              view: 'Crane',
            }),
            'Perihelion_2.log': logOf({
              capture: 'front',
              lines: [],
              seed: 7,
            }),
          },
          result: yield* OWN_RESULT_TEXT,
        }),
      );

      yield* Effect.fromResult(result);
      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/front.png')}`]);
    });
  });

  it.effect('capture reads its own run’s log by its capture’s name where the result file holds neither its command line nor its seed', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion.log': logOf({
              capture: 'crane',
              lines: [LASER_FALLBACK],
              seed: 8,
            }),
            'Perihelion_2.log': logOf({
              capture: 'front',
              lines: [],
              seed: 7,
            }),
          },
          result: CLEAN_RESULT_TEXT,
        }),
      );

      yield* Effect.fromResult(result);
    });
  });

  it.effect('capture fails with EngineRunUnclean where its own run’s log warns of a fallback, though that of another capture of the same name and seed at another View is clean', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion.log': logOf({
              capture: 'front',
              lines: [LASER_FALLBACK],
              seed: 7,
            }),
            'Perihelion_2.log': logOf({
              capture: 'front',
              lines: [],
              seed: 7,
              view: 'Crane',
            }),
          },
          result: yield* OWN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(failure, LASER_FALLBACK_FAILURE);
    });
  });

  it.effect('capture reads its own run’s log from the backup the engine rotated it to, by its seed, where a later run of the same capture took Perihelion.log', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          logs: {
            'Perihelion-backup-2026.12.21-09.14.40.log': logOf({
              capture: 'front',
              lines: [LASER_FALLBACK],
              seed: 7,
            }),
            'Perihelion.log': logOf({
              capture: 'front',
              lines: [],
              seed: 9,
            }),
          },
          result: yield* OWN_RESULT_TEXT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(failure, LASER_FALLBACK_FAILURE);
    });
  });
});
