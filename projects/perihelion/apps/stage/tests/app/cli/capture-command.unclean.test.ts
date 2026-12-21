import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { EngineResultUnreadable, EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { CLEAN_RESULT_TEXT, withCapture, withCaptureFiles, withEngineResult } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The result file of a capture that drew the engine's default material in place of one that failed to compile, which
 * the stage logs as an error.
 */
const STAGE_FALLBACK_RESULT = unindent`
  {
   "reason": "ok",
   "exe": "UnrealEditor",
   "pid": 1,
   "log": {"errors": 1, "warnings": 0, "errors_by_category": {"LogPerihelionStage": 1}, "warnings_by_category": {}, "first_errors": ["LogPerihelionStage: /Game/Generated/Materials/Laser.Laser failed to compile, so the renderer draws the engine's default material in its place: a capture shows it grey."]}
  }
`;

/**
 * The result file of a capture the engine did not call ok, though it exited with 0.
 */
const EXIT_REQUESTED_RESULT = unindent`
  {
   "reason": "exit_request",
   "exe": "UnrealEditor",
   "pid": 1,
   "log": {"errors": 0, "warnings": 0, "errors_by_category": {}, "warnings_by_category": {}, "first_errors": []}
  }
`;

/**
 * The log of a capture whose engine fell back to its default material for two materials that failed to compile, the
 * one for two platforms, as the engine warns of it.
 */
const ENGINE_FALLBACK_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.09:204][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.09:205][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform METAL_SM5, Default Material will be used in game.
  [2026.12.21-09.14.09:311][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Haze.Haze for platform METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command, where the run is not clean', (it) => {
  it.effect('capture fails with EngineRunUnclean, naming what the stage logged, where a material fell back to the engine’s default, though the engine exited 0', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          result: STAGE_FALLBACK_RESULT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message:
              "The capture logged 1 error (LogPerihelionStage 1), though it ended with 0: LogPerihelionStage: /Game/Generated/Materials/Laser.Laser failed to compile, so the renderer draws the engine's default material in its place: a capture shows it grey.",
          }),
        ),
      );
      const printed = yield* TestConsole.logLines;

      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('capture fails with EngineRunUnclean, naming each material once, where the engine warns that it drew its default material in place of one', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          log: ENGINE_FALLBACK_LOG,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: "The capture drew the engine's grey default material in place of 2 materials that did not compile: /Game/Generated/Materials/Laser.Laser, /Game/Generated/Materials/Haze.Haze.",
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineRunUnclean, naming the reason, where the engine does not call the run ok', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          result: EXIT_REQUESTED_RESULT,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: 'The capture did not end ok but with exit_request, though it ended with 0.',
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineResultUnreadable, naming the file, where the game left no result file', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { project, result } = yield* runStage(['capture'], withCaptureFiles());
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const logs = path.join(project, 'Saved/Logs/Perihelion');

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left no readable result file UnrealEditor-1.result.json in ${logs}: NotFound: FileSystem.readFile (${logs}/UnrealEditor-1.result.json)`,
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineResultUnreadable, naming the log, where the game left none', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(['capture'], (effect) => {
        return withCaptureFiles()(withEngineResult(CLEAN_RESULT_TEXT)(effect));
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const logs = path.join(project, 'Saved/Logs/Perihelion');

      deepStrictEqual(
        failure,
        asPrinted(
          EngineResultUnreadable.make({
            message: `The engine left no readable log Perihelion.log in ${logs}: NotFound: FileSystem.readFile (${logs}/Perihelion.log)`,
          }),
        ),
      );
    });
  });
});
