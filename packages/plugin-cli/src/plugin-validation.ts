import { Array, Effect, FileSystem, Path } from 'effect';

import { validateManifests } from '#src/plugin-manifests.ts';
import { validateSkill } from '#src/skill-validation.ts';
import { validationFailed } from '#src/validation-failed.ts';

/**
 * Requires a nonempty collection of skill directories and validates every one.
 */
const validateSkills = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectoryEntries(path.join(root, 'skills'));

  const directories = Array.filter(entries, (entry) => {
    return entry.type === 'Directory';
  });

  if (Array.isArrayEmpty(directories)) {
    return yield* validationFailed('Plugin must contain at least one skill directory');
  }

  return yield* Effect.forEach(
    directories,
    (entry) => {
      return validateSkill(path.join(root, 'skills', entry.name));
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
  function* (directory: string) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const identity = yield* validateManifests(root);
    yield* validateSkills(root);

    return identity;
  },
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(validationFailed(`Could not validate plugin: ${cause.message}`));
  }),
);
