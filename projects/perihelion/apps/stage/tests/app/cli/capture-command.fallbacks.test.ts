import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The log of a capture whose engine fell back to its default material for two materials that failed to compile, the
 * one for two platforms, as the engine warns of it, with the errors it logs on the lines after.
 */
const COMPILE_FALLBACK_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.09:204][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform SF_METAL_SM6, Default Material will be used in game.
  /Game/Generated/Materials/Laser.Laser: error: use of undeclared identifier 'Beam'
  [2026.12.21-09.14.09:205][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Laser.Laser for platform SF_METAL_SM5, Default Material will be used in game.
  [2026.12.21-09.14.09:311][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/Haze.Haze for platform SF_METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

/**
 * The log of a capture whose engine fell back to its default material for a material used with meshes its usage flags
 * do not name, as the engine warns of it once for each usage, beside a warning of a material that only does so in the
 * editor's log.
 */
const USAGE_FALLBACK_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.12:410][  3]LogMaterial: Warning: Material /Game/Generated/Materials/M_Crowd.M_Crowd missing usage flag SkeletalMesh! Default Material will be used in game.
  [2026.12.21-09.14.12:412][  3]LogMaterial: Warning: Material /Game/Generated/Materials/M_Crowd.M_Crowd missing usage flag MorphTargets! Default Material will be used in game.
  [2026.12.21-09.14.12:415][  4]LogMaterial: Warning: Material /Game/Generated/Materials/M_Crowd.M_Crowd missing usage flag SkeletalMesh! Default Material will be used in game.
  [2026.12.21-09.14.12:420][  4]LogShaderCompilers: Verbose: Failed to compile Material /Engine/Transient.Material_13 for platform SF_METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

/**
 * The log of a capture whose engine fell back to its default material both for a material instance whose parent failed
 * to compile, which it names with its instance, and for a material missing a usage flag.
 */
const BOTH_FALLBACKS_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.09:204][  0]LogShaderCompilers: Warning: Failed to compile Material /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_WaveformScreen.MI_Finish_WaveformScreen) for platform SF_METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.12:410][  3]LogMaterial: Warning: Material /Game/Generated/Materials/M_Crowd.M_Crowd missing usage flag SkeletalMesh! Default Material will be used in game.
  [2026.12.21-09.14.12:410][  3]LogMaterial: Warning: Material /Game/Generated/Materials/M_Truss.M_Truss missing usage flag InstancedStaticMeshes! Default Material will be used in game.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

/**
 * What a capture that names no flag fails with where its log is the one given.
 */
const failureOfLog = Effect.fnUntraced(function* (log: string) {
  const { result } = yield* runStage(
    ['capture'],
    withCapture({
      log,
    }),
  );

  return yield* Effect.flip(Effect.fromResult(result));
});

layer(NodeServices.layer)('Capture command, where the engine drew its default material', (it) => {
  it.effect('capture fails with EngineRunUnclean, naming each material once, where the engine warns that a material failed to compile', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(COMPILE_FALLBACK_LOG);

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

  it.effect('capture fails with EngineRunUnclean, naming the material and each usage once, where the engine warns that a material misses a usage flag', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(USAGE_FALLBACK_LOG);

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: "The capture drew the engine's grey default material in place of 1 material that lacks a usage flag: /Game/Generated/Materials/M_Crowd.M_Crowd (SkeletalMesh, MorphTargets).",
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineRunUnclean, naming both kinds, where a material instance failed to compile and materials miss usage flags', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(BOTH_FALLBACKS_LOG);

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message:
              "The capture drew the engine's grey default material in place of 1 material that did not compile: /Game/Generated/Materials/M_Finish.M_Finish (MI:/Game/Generated/Materials/MI_Finish_WaveformScreen.MI_Finish_WaveformScreen); and of 2 materials that lack a usage flag: /Game/Generated/Materials/M_Crowd.M_Crowd (SkeletalMesh), /Game/Generated/Materials/M_Truss.M_Truss (InstancedStaticMeshes).",
          }),
        ),
      );
    });
  });
});
