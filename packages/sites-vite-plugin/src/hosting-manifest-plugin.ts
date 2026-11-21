import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem, MutableRef, Path } from 'effect';
import type { Plugin } from 'vite-plus';

/**
 * Copies the project's hosting manifest, `.openai/hosting.json`, into a fresh `dist/.openai/`, where the Sites
 * platform reads it from the build output.
 */
export const copyHostingManifest = Effect.fn('copyHostingManifest')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const output = path.resolve(root, 'dist', '.openai');

  yield* fileSystem.remove(output, {
    force: true,
    recursive: true,
  });
  yield* fileSystem.makeDirectory(output, {
    recursive: true,
  });
  yield* fileSystem.copyFile(path.resolve(root, '.openai', 'hosting.json'), path.resolve(output, 'hosting.json'));
});

/**
 * Writes the hosting manifest into the build output after every `vp build`.
 */
export const hostingManifestPlugin = (): Plugin => {
  const root = MutableRef.make('');

  return {
    apply: 'build',
    closeBundle: () => {
      return Effect.runPromise(copyHostingManifest(MutableRef.get(root)).pipe(Effect.provide(NodeServices.layer)));
    },
    configResolved: (config) => {
      MutableRef.set(root, config.root);
    },
    name: 'sites-hosting-manifest',
  };
};
