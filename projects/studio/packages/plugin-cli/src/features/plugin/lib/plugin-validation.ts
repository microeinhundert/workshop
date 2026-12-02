import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { validateManifests } from '#src/features/plugin/lib/plugin-manifests.ts';
import { validateSkill } from '#src/features/skill/lib/skill-validation.ts';
import { failedWith, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * Requires a nonempty collection of skill directories and validates every one, holding the named skill to the stage
 * catalog.
 */
const validateSkills = Effect.fnUntraced(function* (root: string, catalogSkill: Option.Option<string>) {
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

  if (Option.isSome(catalogSkill) && !Array.contains(names, catalogSkill.value)) {
    return yield* validationFailed(`--catalog-skill names no skill directory: ${catalogSkill.value}`);
  }

  return yield* Effect.forEach(
    directories,
    (entry) => {
      return validateSkill(path.join(root, 'skills', entry.name), Option.contains(catalogSkill, entry.name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Validates a deliverable plugin's manifests and every immediate skill directory.
 */
export const validatePlugin = Effect.fn('validatePlugin')(
  function* (directory: string, catalogSkill: Option.Option<string>) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const identity = yield* validateManifests(root);
    yield* validateSkills(root, catalogSkill);

    return identity;
  },
  Effect.catchTag('PlatformError', failedWith('Could not validate plugin')),
);
