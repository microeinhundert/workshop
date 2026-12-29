import { Array, Function, Option, pipe, Predicate, Record, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import type { EngineResult } from '#src/features/engine-runs/model/engine-result.ts';
import { EngineRunUnclean } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The engine's warning that a material failed to compile for a platform, so that the renderer draws its
 * default material in its place, after the time and frame the engine puts first, with the errors on the
 * lines after (`ShaderCompiler.cpp`): `LogShaderCompilers: Warning: Failed to compile
 * Material <material> for platform <platform>, Default Material will be used in game.`, the material as
 * the engine names it while it compiles (a material instance's parent followed by `(MI:<instance>)`).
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
 * The engine's warning that it could not cache a material's shaders for a platform, so that the renderer draws its
 * default material in its place, as an asset's warning (`Material.cpp`): `LogMaterial: Warning: [AssetLog] <asset>:
 * Failed to compile Material for platform <platform>, Default Material will be used in game.`, the asset by its file.
 */
const AssetCompileFallbackLine = Schema.String.pipe(
  Schema.decodeTo(
    Schema.TemplateLiteralParser([Schema.String, 'LogMaterial: Warning: [AssetLog] ', Schema.String, ': Failed to compile Material for platform ', Schema.String, ', Default Material will be used in game.']),
    SchemaTransformation.passthroughSupertype(),
  ),
);

/**
 * Reads a line as the warning of a material whose shaders could not be cached, none where it is not that line.
 */
const decodeAssetCompileFallbackLine = Schema.decodeOption(AssetCompileFallbackLine);

/**
 * The engine's warning that it could not cache a material instance's shaders for a platform, as an asset's warning
 * (`MaterialInstance.cpp`): `LogMaterial: Warning: [AssetLog] <asset>: Failed to compile Material Instance with Base
 * <material> for platform <platform>, Default Material will be used in game.`, the parent by its name alone.
 */
const AssetInstanceFallbackLine = Schema.String.pipe(
  Schema.decodeTo(
    Schema.TemplateLiteralParser([Schema.String, 'LogMaterial: Warning: [AssetLog] ', Schema.String, ': Failed to compile Material Instance with Base ', Schema.String, ' for platform ', Schema.String, ', Default Material will be used in game.']),
    SchemaTransformation.passthroughSupertype(),
  ),
);

/**
 * Reads a line as the warning of a material instance whose shaders could not be cached, none where it is not that line.
 */
const decodeAssetInstanceFallbackLine = Schema.decodeOption(AssetInstanceFallbackLine);

/**
 * The material a line warns did not compile, in any of the engine's three wordings, named as the line names it, an
 * instance named by its asset with its parent after; none where the line is no such warning.
 */
const uncompiledOf = (line: string) => {
  return pipe(
    Option.map(decodeCompileFallbackLine(line), (parts) => {
      return Tuple.get(parts, 2);
    }),
    Option.orElse(() => {
      return Option.map(decodeAssetCompileFallbackLine(line), (parts) => {
        return Tuple.get(parts, 2);
      });
    }),
    Option.orElse(() => {
      return Option.map(decodeAssetInstanceFallbackLine(line), (parts) => {
        return `${Tuple.get(parts, 2)} (an instance of ${Tuple.get(parts, 4)})`;
      });
    }),
  );
};

/**
 * The materials a log warns failed to compile, each once, in the order first warned of.
 */
const uncompiledMaterials = (lines: readonly string[]) => {
  return pipe(lines, Array.map(uncompiledOf), Array.getSomes, Array.dedupe);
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
 * A fallback the result file records, `<subject>: <reason>`, in words: `<subject> (<reason>)`.
 */
const fallbackInWords = (entry: string) => {
  return pipe(
    entry,
    String.indexOf(': '),
    Option.match({
      onNone: Function.constant(entry),
      onSome: (at) => {
        return `${pipe(entry, String.slice(0, at))} (${pipe(entry, String.slice(at + 2))})`;
      },
    }),
  );
};

/**
 * The fallbacks to the default material the result file records, in words, the first it lists by name and
 * the rest counted: `3 materials its result file records: <a> (<reason>), <b> (<reason>) and 1 more`;
 * none where it records none, as the log names what the engine compiles while it plays, but only the
 * result file what it caches when it loads.
 */
const recordedPart = ({ fallbacks }: EngineResult) => {
  const recorded = Record.get(fallbacks, 'default_material');

  if (Option.isNone(recorded) || recorded.value.count === 0) {
    return [];
  }

  const { count, first } = recorded.value;
  const named = Array.join(Array.map(first, fallbackInWords), ', ');
  const rest = count - first.length;

  if (rest > 0) {
    return [`${counted(count, 'material')} its result file records: ${named} and ${rest} more`];
  }

  return [`${counted(count, 'material')} its result file records: ${named}`];
};

/**
 * The verdict of a run of the game, titled as its message names it, from the log it wrote and its
 * result file: fails with `EngineRunUnclean` where the engine drew its grey default material in place
 * of one, which it warns of but does not count as an error, naming each material that did not compile
 * and each that misses a usage flag with its usages, and the fallbacks to it the result file records.
 */
export const requireOwnMaterials = (title: string, log: string, result: EngineResult): Result.Result<void, EngineRunUnclean> => {
  const lines = String.split(log, '\n');
  const parts = [...uncompiledPart(uncompiledMaterials(lines)), ...usagePart(usageFallbacks(lines)), ...recordedPart(result)];

  if (Array.isReadonlyArrayEmpty(parts)) {
    return Result.void;
  }

  return Result.fail(
    EngineRunUnclean.make({
      message: `${title} drew the engine's grey default material in place of ${Array.join(parts, '; and of ')}.`,
    }),
  );
};
