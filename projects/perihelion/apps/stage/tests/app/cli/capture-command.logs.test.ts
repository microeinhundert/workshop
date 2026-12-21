import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { runFilesStem, withCapture } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The engine's warning that it drew its default material in place of the lasers' material, which failed to compile.
 */
const LASER_FALLBACK = '[2026.12.21-09.14.09:204][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform METAL_SM6, Default Material will be used in game.';

layer(NodeServices.layer)('Capture command, with a log and a result file of its own', (it) => {
  it.effect('capture gives its run a log and a result file of its own in the checkout’s Saved/Logs/Runs, after the kind of run, its time and the command line’s process', () => {
    return Effect.gen(function* () {
      const { lines, project, result } = yield* runStage(['capture'], withCapture());
      const stem = yield* runFilesStem(project, 'capture');

      yield* Effect.fromResult(result);

      assert.include(lastLine(lines), `-ABSLOG=${stem}.log -ResultFile=${stem}.result.json`);
    });
  });

  it.effect('capture fails with EngineRunUnclean where the log it gave its run warns of a fallback', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture'],
        withCapture({
          log: LASER_FALLBACK,
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: "The capture drew the engine's grey default material in place of 1 material that did not compile: /Game/Generated/Materials/Laser.Laser.",
          }),
        ),
      );
    });
  });
});
