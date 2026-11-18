import { Array, Effect, FileSystem, Path } from 'effect';

/**
 * Reads the bundled packages' licenses into one `/*!` banner comment.
 * Minifiers preserve `/*!` comments, so the licenses survive in the shipped bundles.
 */
export const readLicenses = Effect.fn('readLicenses')(function* (root: string, packages: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const licenses = yield* Effect.forEach(
    packages,
    (name) => {
      return fileSystem.readFileString(path.resolve(root, 'node_modules', name, 'LICENSE'));
    },
    { concurrency: 'unbounded' },
  );

  return `/*!\n${Array.join(licenses, '\n')}\n*/`;
});
