import { Array, Option, pipe, Result, String } from 'effect';

import { counted } from '#src/shared/model/counted.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';

/**
 * The engine's warning that a material failed to compile for a platform, so that the renderer draws its default
 * material in its place (`LogShaderCompilers: Warning: Failed to compile Material <path> for platform …, Default
 * Material will be used in game`): the material's path.
 */
const DEFAULT_MATERIAL_WARNING = /LogShaderCompilers: Warning: Failed to compile Material (\S+) for platform [^\n]*Default Material will be used in game/gu;

/**
 * The materials a log warns the engine drew its default material in place of, each once, in the order first warned of.
 */
const fallbackMaterials = (log: string) => {
  return pipe(
    log,
    String.matchAll(DEFAULT_MATERIAL_WARNING),
    Array.fromIterable,
    Array.map(([, material]) => {
      return Option.fromUndefinedOr(material);
    }),
    Array.getSomes,
    Array.dedupe,
  );
};

/**
 * The verdict of a run of the game, titled as its message names it, from the log it wrote: fails with
 * `EngineRunUnclean`, naming each material, where the engine drew its grey default material in place of one that did
 * not compile, which it warns of but does not count as an error.
 */
export const requireCompiledMaterials = (title: string, log: string): Result.Result<void, EngineRunUnclean> => {
  const materials = fallbackMaterials(log);

  if (Array.isReadonlyArrayEmpty(materials)) {
    return Result.void;
  }

  return Result.fail(
    EngineRunUnclean.make({
      message: `${title} drew the engine's grey default material in place of ${counted(materials.length, 'material')} that did not compile: ${Array.join(materials, ', ')}.`,
    }),
  );
};
