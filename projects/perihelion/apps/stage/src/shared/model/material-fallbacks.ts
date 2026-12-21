import { Array, pipe, Predicate, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { counted } from '#src/shared/model/counted.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';

/**
 * The engine's warning that a material failed to compile for a platform, so that the renderer draws its default
 * material in its place, after the time and frame the engine puts first, with the errors on the lines after
 * (`ShaderCompiler.cpp`): `LogShaderCompilers: Warning: Failed to compile Material <material> for platform <platform>,
 * Default Material will be used in game.`, the material as the engine names it while it compiles (a material
 * instance's parent followed by `(MI:<instance>)`).
 */
const CompileFallbackLine = Schema.String.pipe(
  Schema.decodeTo(
    Schema.TemplateLiteralParser([Schema.String, 'LogShaderCompilers: Warning: Failed to compile Material ', Schema.String, ' for platform ', Schema.String, ', Default Material will be used in game.']),
    SchemaTransformation.passthroughSupertype(),
  ),
);

/**
 * Reads a line as the warning of a material that failed to compile, none where it is not that line.
 */
const decodeCompileFallbackLine = Schema.decodeOption(CompileFallbackLine);

/**
 * The engine's warning that a material is drawn on a kind of mesh its usage flags do not name, so that the renderer
 * draws its default material in its place, after the time and frame the engine puts first (`Material.cpp`,
 * `MaterialInstance.cpp`): `LogMaterial: Warning: Material <path> missing usage flag <usage>! Default Material will be
 * used in game.`, the usage by the engine's name for it (`SkeletalMesh`, `MorphTargets`, …).
 */
const UsageFallbackLine = Schema.String.pipe(
  Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LogMaterial: Warning: Material ', Schema.String, ' missing usage flag ', Schema.String, '! Default Material will be used in game.']), SchemaTransformation.passthroughSupertype()),
);

/**
 * Reads a line as the warning of a material missing a usage flag, none where it is not that line.
 */
const decodeUsageFallbackLine = Schema.decodeOption(UsageFallbackLine);

/**
 * The materials a log warns failed to compile, each once, in the order first warned of.
 */
const uncompiledMaterials = (lines: readonly string[]) => {
  return pipe(
    Array.map(lines, (line) => {
      return decodeCompileFallbackLine(line);
    }),
    Array.getSomes,
    Array.map((parts) => {
      return Tuple.get(parts, 2);
    }),
    Array.dedupe,
  );
};

/**
 * A material the engine warns misses a usage flag, with each usage it misses once, in the order first warned of.
 */
interface UsageFallback {
  readonly material: string;
  readonly usages: readonly string[];
}

/**
 * The materials a log warns miss a usage flag, each once with the usages it misses, in the order first warned of.
 */
const usageFallbacks = (lines: readonly string[]): readonly UsageFallback[] => {
  const warnings = Array.getSomes(
    Array.map(lines, (line) => {
      return decodeUsageFallbackLine(line);
    }),
  );

  const materials = Array.dedupe(
    Array.map(warnings, (parts) => {
      return Tuple.get(parts, 2);
    }),
  );

  return Array.map(materials, (material) => {
    const ofMaterial = Array.filter(warnings, (parts) => {
      return Tuple.get(parts, 2) === material;
    });

    const usages = Array.map(ofMaterial, (parts) => {
      return Tuple.get(parts, 4);
    });

    return {
      material,
      usages: Array.dedupe(usages),
    };
  });
};

/**
 * The materials that did not compile, in words: `2 materials that did not compile: <a>, <b>`; none where there is none.
 */
const uncompiledPart = (materials: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(materials)) {
    return [];
  }

  return [`${counted(materials.length, 'material')} that did not compile: ${Array.join(materials, ', ')}`];
};

/**
 * The materials that miss a usage flag, in words, each with its usages: `1 material that lacks a usage flag: <a>
 * (SkeletalMesh, MorphTargets)`; none where there is none.
 */
const usagePart = (fallbacks: readonly UsageFallback[]) => {
  if (Array.isReadonlyArrayEmpty(fallbacks)) {
    return [];
  }

  const named = Array.map(fallbacks, ({ material, usages }) => {
    return `${material} (${Array.join(usages, ', ')})`;
  });

  const verb = Predicate.isTupleOf(fallbacks, 1) ? 'lacks' : 'lack';

  return [`${counted(fallbacks.length, 'material')} that ${verb} a usage flag: ${Array.join(named, ', ')}`];
};

/**
 * The verdict of a run of the game, titled as its message names it, from the log it wrote: fails with
 * `EngineRunUnclean` where the engine drew its grey default material in place of one, which it warns of but does not
 * count as an error, naming each material that did not compile and each that misses a usage flag with its usages.
 */
export const requireOwnMaterials = (title: string, log: string): Result.Result<void, EngineRunUnclean> => {
  const lines = String.split(log, '\n');
  const parts = [...uncompiledPart(uncompiledMaterials(lines)), ...usagePart(usageFallbacks(lines))];

  if (Array.isReadonlyArrayEmpty(parts)) {
    return Result.void;
  }

  return Result.fail(
    EngineRunUnclean.make({
      message: `${title} drew the engine's grey default material in place of ${Array.join(parts, '; and of ')}.`,
    }),
  );
};
