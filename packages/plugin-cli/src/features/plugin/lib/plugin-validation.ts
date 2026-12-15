import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { validateManifests } from '#src/features/plugin/lib/plugin-manifests.ts';
import { validateSkill } from '#src/features/skill/lib/skill-validation.ts';
import { failedWith, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * A skill whose questionnaire comes from a catalog tool, and that tool's name.
 */
export interface Catalog {
  readonly skill: string;
  readonly tool: string;
}

/**
 * The catalog named by the two flags that name it together, or none when neither is given.
 */
export const catalogOf = (skill: Option.Option<string>, tool: Option.Option<string>) => {
  if (Option.isSome(skill) && Option.isSome(tool)) {
    return Effect.succeedSome<Catalog>({
      skill: skill.value,
      tool: tool.value,
    });
  }

  if (Option.isNone(skill) && Option.isNone(tool)) {
    return Effect.succeedNone;
  }

  return Effect.fail(validationFailed('--catalog-skill and --catalog-tool name a catalog together: give both or neither'));
};

/**
 * The tool a skill must defer to: the catalog's tool for the catalog's skill, none for any other skill.
 */
const catalogToolOf = (catalog: Option.Option<Catalog>, skill: string) => {
  return catalog.pipe(
    Option.filter((named) => {
      return named.skill === skill;
    }),
    Option.map((named) => {
      return named.tool;
    }),
  );
};

/**
 * Requires a nonempty collection of skill directories and validates every one, holding the catalog's skill to its
 * catalog tool.
 */
const validateSkills = Effect.fnUntraced(function* (root: string, catalog: Option.Option<Catalog>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectoryEntries(path.join(root, 'skills'));

  const directories = Array.filter(entries, (entry) => {
    return entry.type === 'Directory';
  });

  if (Array.isArrayEmpty(directories)) {
    return yield* validationFailed('Plugin must contain at least one skill directory');
  }

  const names = Array.map(directories, (entry) => {
    return entry.name;
  });

  if (Option.isSome(catalog) && !Array.contains(names, catalog.value.skill)) {
    return yield* validationFailed(`--catalog-skill names no skill directory: ${catalog.value.skill}`);
  }

  return yield* Effect.forEach(
    directories,
    (entry) => {
      return validateSkill(path.join(root, 'skills', entry.name), catalogToolOf(catalog, entry.name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Validates a deliverable plugin's manifests, its connection and every immediate skill directory.
 */
export const validatePlugin = Effect.fn('validatePlugin')(
  function* (directory: string, catalog: Option.Option<Catalog>) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const identity = yield* validateManifests(root);
    yield* validateSkills(root, catalog);

    return identity;
  },
  Effect.catchTag('PlatformError', failedWith('Could not validate plugin')),
);
