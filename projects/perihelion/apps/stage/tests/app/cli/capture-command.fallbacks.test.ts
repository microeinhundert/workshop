import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';
import { CLEAN_GAME_LOG, CLEAN_RESULT_TEXT, withCapture } from '#tests/helpers/agent-runs.ts';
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
 * The log of a capture whose engine fell back to its default material where it cached a material's and a material
 * instance's shaders, as it warns of it with the asset's file first (`Material.cpp`, `MaterialInstance.cpp`), with the
 * errors on the lines after.
 */
const ASSET_FALLBACK_LOG = unindent`
  [2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion
  [2026.12.21-09.14.09:204][  0]LogMaterial: Warning: [AssetLog] ../../../../Perihelion/Content/Generated/Materials/Laser.uasset: Failed to compile Material for platform SF_METAL_SM6, Default Material will be used in game.
  	/Game/Generated/Materials/Laser.Laser: error: use of undeclared identifier 'Beam'
  [2026.12.21-09.14.09:311][  0]LogMaterial: Warning: [AssetLog] ../../../../Perihelion/Content/Generated/Materials/MI_Finish_Rail.uasset: Failed to compile Material Instance with Base M_Finish for platform SF_METAL_SM6, Default Material will be used in game.
  [2026.12.21-09.14.31:540][412]LogAgentCapture: Display: Wrote /stage/Saved/Agent/front.png
`;

/**
 * The result file of a capture the engine calls ok, which records two fallbacks to its default material.
 */
const FALLBACK_RESULT_TEXT = unindent`
  {
   "schema": 1,
   "kind": "ue_process_result",
   "exit_code": 0,
   "reason": "ok",
   "agent_mode": true,
   "exe": "UnrealEditor",
   "pid": 1,
   "log": {"errors": 0, "warnings": 2, "errors_by_category": {}, "warnings_by_category": {"LogRun": 2}, "first_errors": []},
   "fallbacks": {"default_material": {"count": 3, "first": ["Laser: compile failed", "Haze: no cooked shader map"]}}
  }
`;

/**
 * The result file of a capture the engine calls ok, which records one fallback to its default material, without a
 * reason, and an empty record of another kind.
 */
const LONE_FALLBACK_RESULT_TEXT = unindent`
  {
   "reason": "ok",
   "log": {"errors": 0, "warnings": 1, "errors_by_category": {}, "warnings_by_category": {"LogRun": 1}, "first_errors": []},
   "fallbacks": {"default_texture": {"count": 0, "first": []}, "default_material": {"count": 1, "first": ["Laser"]}}
  }
`;

/**
 * What a capture that names no flag fails with where its log is the one given, and its result file the one given or a
 * clean one.
 */
const failureOfLog = Effect.fnUntraced(function* (log: string, result: string = CLEAN_RESULT_TEXT) {
  const run = yield* runStage(
    ['capture'],
    withCapture({
      log,
      result,
    }),
  );

  return yield* Effect.flip(Effect.fromResult(run.result));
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

  it.effect('capture fails with EngineRunUnclean, naming each asset, where the engine warns that it could not cache the shaders of a material or a material instance', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(ASSET_FALLBACK_LOG);

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message:
              "The capture drew the engine's grey default material in place of 2 materials that did not compile: ../../../../Perihelion/Content/Generated/Materials/Laser.uasset, ../../../../Perihelion/Content/Generated/Materials/MI_Finish_Rail.uasset (an instance of M_Finish).",
          }),
        ),
      );
    });
  });

  it.effect('capture fails with EngineRunUnclean, naming the first fallbacks, where its result file records fallbacks to the default material that its log does not name', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(CLEAN_GAME_LOG, FALLBACK_RESULT_TEXT);

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: "The capture drew the engine's grey default material in place of 3 materials its result file records: Laser (compile failed), Haze (no cooked shader map) and 1 more.",
          }),
        ),
      );
    });
  });

  it.effect('capture names a fallback its result file records without a reason by its subject alone, and passes over other kinds of fallback', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOfLog(CLEAN_GAME_LOG, LONE_FALLBACK_RESULT_TEXT);

      deepStrictEqual(
        failure,
        asPrinted(
          EngineRunUnclean.make({
            message: "The capture drew the engine's grey default material in place of 1 material its result file records: Laser.",
          }),
        ),
      );
    });
  });
});
