import { Array, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

import { validateReferences } from '#src/features/skill/lib/skill-references.ts';
import { validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * Reads the YAML frontmatter text without mistaking body examples for metadata.
 */
const frontmatter = (source: string) => {
  return pipe(
    source,
    String.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u),
    Option.flatMap((match) => {
      return Array.get(match, 1);
    }),
  );
};

/**
 * Requires a skill whose questionnaire comes from the stage catalog to defer to it and list no stages of its own.
 */
const requireCatalog = (name: string, source: string) => {
  if (!pipe(source, String.includes('compose_stage_catalog'))) {
    return Result.fail(validationFailed(`${name}/SKILL.md must defer to compose_stage_catalog`));
  }

  if (/^[0-9]+\. \*\*/mu.test(source)) {
    return Result.fail(validationFailed(`${name}/SKILL.md must not restate a numbered stage list`));
  }

  return Result.succeed(undefined);
};

/**
 * Requires folder-matching metadata declared in the actual header, not a body example.
 */
const requireHeader = (name: string, source: string) => {
  const header = frontmatter(source);

  if (Option.isNone(header)) {
    return Result.fail(validationFailed(`${name}/SKILL.md requires frontmatter`));
  }

  if (!Array.contains(String.split(header.value, /\r?\n/u), `name: ${name}`)) {
    return Result.fail(validationFailed(`${name}/SKILL.md must declare name: ${name}`));
  }

  if (!/^description:\s*\S/mu.test(header.value)) {
    return Result.fail(validationFailed(`${name}/SKILL.md requires a description`));
  }

  return Result.succeed(undefined);
};

/**
 * Validates one skill's folder identity, description, reference graph and, when `stageCatalog` is set, its deferral to
 * the stage catalog.
 */
export const validateSkill = Effect.fn('validateSkill')(
  function* (directory: string, stageCatalog: boolean) {
    const path = yield* Path.Path;
    const fileSystem = yield* FileSystem.FileSystem;
    const name = path.basename(path.resolve(directory));
    const source = yield* fileSystem.readFileString(path.join(directory, 'SKILL.md'));
    yield* Effect.fromResult(requireHeader(name, source));

    if (stageCatalog) {
      yield* Effect.fromResult(requireCatalog(name, source));
    }

    return yield* validateReferences(directory);
  },
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(validationFailed(`Could not validate skill: ${cause.message}`));
  }),
);
