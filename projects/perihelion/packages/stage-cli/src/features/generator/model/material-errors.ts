import { Array, Option, pipe, Predicate, Record, String } from 'effect';

import { logLine } from '#src/features/engine-runs/model/bad-end.ts';
import { MaterialsBroken } from '#src/features/generator/model/content-failures.ts';
import { counted } from '#src/shared/model/counted.ts';
import { withoutDumpLines } from '#src/shared/model/shader-dump.ts';
import { spokenList } from '#src/shared/model/spoken-list.ts';

/**
 * The most errors, and the most materials of one error, that a message holds: the log has the rest.
 */
const MOST_SHOWN = 10;

/**
 * The Generator's own error where it ends because a material does not compile
 * (`MaterialAssetWriter.cpp`), as the step runs or as what it made is saved, which tells such
 * a run from one that failed for another reason after the engine had warned of a material.
 */
const GENERATOR_FAILURE = /LogPerihelionGenerate: Error: The step \w+ (?:failed|could not save): The material [^\n]+ does not compile for /u;

/**
 * Whether a log tells that the Generator ended because a material does not compile.
 */
const isGeneratorFailure = (text: string) => {
  return GENERATOR_FAILURE.test(text);
};

/**
 * What a log holds of one material that does not compile, up to the log's next line: the engine's warning, which each
 * such material has (`ShaderCompiler.cpp`), or the Generator's error, which names the first alone. The material is the
 * last object its line names: an instance's stands behind its parent's.
 */
const MATERIAL_ERRORS = /(?:Failed to compile Material|The material) [^\n]*?\.(?<material>\w+)\)? (?:for platform \w+, Default Material will be used in game\.|does not compile for \w+: ?)(?<errors>[\s\S]*?)(?=\n\[\d{4}\.\d{2}\.\d{2}-|$)/gu;

/**
 * Where the next error of a material starts: the line that names the shader
 * it stands in, or what the engine says of a job that ended without an error.
 */
const NEXT_ERROR = /\n(?=[^\n]+: Shader [^\n]+, Permutation \d+, VF |Internal Error!)/u;

/**
 * The shader, the permutation and the vertex factory an error names, in which
 * alone the same error differs from one shader, or one material, to the next.
 */
const SHADER_OF_ERROR = /: Shader [^\n]+, Permutation \d+, VF [^\n]+:(?=\n)/u;

/**
 * An error of the compiler's, and the material it is in.
 */
interface MaterialError {
  readonly error: string;
  readonly material: string;
}

/**
 * Whether an error is only what the engine says of a job that ended without one of the compiler's.
 */
const isUntold = String.startsWith('Internal Error!');

/**
 * The errors of one material: without the jobs that ended without a word, which
 * say nothing beside an error of the compiler's, unless there is nothing else.
 */
const errorsOf = (text: string) => {
  const errors = pipe(withoutDumpLines(text), String.split(NEXT_ERROR), Array.map(String.trim));
  const told = Array.filter(errors, Predicate.not(isUntold));

  if (Array.isReadonlyArrayEmpty(told)) {
    return errors;
  }

  return told;
};

/**
 * The errors a match of {@link MATERIAL_ERRORS} holds, each with its material.
 */
const materialErrorsOf = ({ groups }: RegExpMatchArray): readonly MaterialError[] => {
  return Array.map(errorsOf(groups?.errors ?? ''), (error) => {
    return {
      error,
      material: groups?.material ?? '',
    };
  });
};

/**
 * The materials some errors are in, each once.
 */
const materialsOf = (errors: readonly [MaterialError, ...MaterialError[]]) => {
  return Array.dedupe(
    Array.map(errors, ({ material }) => {
      return material;
    }),
  );
};

/**
 * Some errors, those alike in all but the shader they stand in together, in the order each first came.
 */
const alikeErrors = (errors: readonly [MaterialError, ...MaterialError[]]) => {
  return Record.values(
    Array.groupBy(errors, ({ error }) => {
      return String.replace(error, SHADER_OF_ERROR, '');
    }),
  );
};

/**
 * The materials an error is in, in words: the first of many, and how many more there are.
 */
const materialsInWords = (materials: readonly [string, ...string[]]) => {
  const more = materials.length - MOST_SHOWN;

  if (more <= 0) {
    return spokenList(materials);
  }

  return `${Array.join(Array.take(materials, MOST_SHOWN), ', ')} and ${more} more`;
};

/**
 * What a message opens with: the material that does not compile, or how many they are.
 */
const titleOf = (materials: readonly [string, ...string[]]) => {
  if (Predicate.isTupleOfAtLeast(materials, 2)) {
    return `${materials.length} materials do not compile for the Mac:`;
  }

  return `The material ${Array.headNonEmpty(materials)} does not compile for the Mac:`;
};

/**
 * What a message says of one error: the compiler's words, as the first shader it stands in has them, and the materials
 * it is in, unless the run broke one alone, which the message has named.
 */
const errorInWords = (alike: readonly [MaterialError, ...MaterialError[]], broken: number) => {
  const { error } = Array.headNonEmpty(alike);

  if (broken > 1) {
    return `${error}\n\nIn ${materialsInWords(materialsOf(alike))}.`;
  }

  return error;
};

/**
 * Whether an error is in more materials than a message names.
 */
const isInMany = (alike: readonly [MaterialError, ...MaterialError[]]) => {
  return materialsOf(alike).length > MOST_SHOWN;
};

/**
 * What ends a message that leaves out errors, or materials of one: how many
 * errors it leaves out, and where the log is; nothing where it holds them all.
 */
const restInWords = (errors: readonly (readonly [MaterialError, ...MaterialError[]])[], log: string) => {
  if (errors.length > MOST_SHOWN) {
    return [`${counted(errors.length - MOST_SHOWN, 'more error')} in the log.`, logLine(log)];
  }

  if (Array.some(errors, isInMany)) {
    return [logLine(log)];
  }

  return [];
};

/**
 * The failure that tells some errors: names the material, or each of several, with
 * every error once, however many shaders, permutations and materials it is in, and
 * says how many more there are, and where the log is, where they are too many to show.
 */
const brokenBy = (found: readonly [MaterialError, ...MaterialError[]], log: string) => {
  const materials = materialsOf(found);
  const errors = alikeErrors(found);

  const shown = Array.map(Array.take(errors, MOST_SHOWN), (alike) => {
    return errorInWords(alike, materials.length);
  });

  const rest = restInWords(errors, log);

  return MaterialsBroken.make({
    message: Array.join([titleOf(materials), ...shown, ...rest], '\n\n'),
  });
};

/**
 * The failure of a run of the Generator that ended because materials do not compile, read from the text of the run's
 * log, whose place is given, with the errors in the log's order; none where the run ended for another reason.
 */
export const brokenMaterials = (text: string, log: string) => {
  return pipe(
    Option.liftPredicate(text, isGeneratorFailure),
    Option.map(String.matchAll(MATERIAL_ERRORS)),
    Option.map(Array.fromIterable),
    Option.map(Array.flatMap(materialErrorsOf)),
    Option.flatMap(Option.liftPredicate(Array.isReadonlyArrayNonEmpty<MaterialError>)),
    Option.map((found) => {
      return brokenBy(found, log);
    }),
  );
};
