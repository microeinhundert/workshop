import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Layer, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

import { hashSources } from '#src/shared/lib/source-hashes.ts';

/**
 * The platform file system, except that an entry of a folder is gone as soon as any folder was listed.
 */
const removingOnceListed = Effect.fnUntraced(function* (removed: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const vanishing: FileSystem.FileSystem = {
    ...fileSystem,
    glob: () => {
      return Effect.die('a glob was matched, which lists the folders behind this listing');
    },
    readDirectoryEntries: (folder) => {
      return Effect.tap(fileSystem.readDirectoryEntries(folder), () => {
        return fileSystem.remove(removed, {
          force: true,
          recursive: true,
        });
      });
    },
  };

  return vanishing;
});

/**
 * The paths a build recorded, without their hashes.
 */
const recordedPaths = (hashes: string): readonly string[] => {
  return pipe(hashes, String.trim, String.split('\n'), Array.map(String.replace(/^[0-9a-f]{64} {2}/u, '')));
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('the sources a build records while they change', (it) => {
  it.effect.each([
    {
      outcome: ['one.ts'],
      removed: 'nested',
      what: 'counts a folder below a source as empty',
    },
    {
      outcome: ['NotFound'],
      removed: 'one.ts',
      what: 'fails on a file',
    },
  ])('$what that is gone since its parent was listed', ({ outcome, removed }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const app = yield* fileSystem.makeTempDirectoryScoped();

      yield* fileSystem.makeDirectory(path.join(app, 'nested'));
      yield* fileSystem.writeFileString(path.join(app, 'nested', 'two.ts'), 'export {};');
      yield* fileSystem.writeFileString(path.join(app, 'one.ts'), 'export {};');

      const vanishing = yield* removingOnceListed(path.join(app, removed));

      const recorded = yield* hashSources([
        {
          root: app,
          source: '',
        },
      ]).pipe(
        Effect.map(recordedPaths),
        Effect.catchReason('PlatformError', 'NotFound', ({ _tag }) => {
          return Effect.succeed([_tag]);
        }),
        Effect.provideService(FileSystem.FileSystem, vanishing),
      );

      assert.deepStrictEqual(recorded, outcome);
    });
  });
});
