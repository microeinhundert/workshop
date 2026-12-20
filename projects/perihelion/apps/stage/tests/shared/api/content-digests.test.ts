import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, HashMap, Layer, Option, Path, pipe, String } from 'effect';
import { CliError } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { contentDigests } from '#src/shared/api/content-digests.ts';

/**
 * The SHA-256 of the text `map`.
 */
const MAP_DIGEST = '60be9861750facbfad8758254a2f76c0cfe78d54459a3bc187d49b1401fcd8e8';

/**
 * The paths a digest map holds, sorted.
 */
const pathsOf = (digests: HashMap.HashMap<string, string>) => {
  return pipe(HashMap.keys(digests), Array.fromIterable, Array.sort(String.Order));
};

/**
 * The file system whose listing cannot tell what an entry is, as some file systems answer: every entry is `Unknown`.
 */
const listingUnknown = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  return {
    ...fileSystem,
    readDirectoryEntries: (folder) => {
      return fileSystem.readDirectoryEntries(folder).pipe(
        Effect.map(
          Array.map(({ name }): FileSystem.DirectoryEntry => {
            return {
              name,
              type: 'Unknown',
            };
          }),
        ),
      );
    },
  };
};

layer(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto))('Content digests', (it) => {
  it.effect('contentDigests digests every file below the folder by its path, with / between its parts', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'Content/Generated/Maps/Stage.umap': 'map',
        'Content/Generated/Meshes/SM_Truss.uasset': 'truss',
      });

      const path = yield* Path.Path;
      const digests = yield* contentDigests(path.join(root, 'Content'));

      assert.deepStrictEqual(pathsOf(digests), ['Generated/Maps/Stage.umap', 'Generated/Meshes/SM_Truss.uasset']);
      assert.deepStrictEqual(HashMap.get(digests, 'Generated/Maps/Stage.umap'), Option.some(MAP_DIGEST));
    });
  });

  it.effect("contentDigests passes over dot files and dot folders, which the Generator does not write (Finder's .DS_Store)", () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'Content/.DS_Store': 'finder',
        'Content/.hidden/Leftover.uasset': 'leftover',
        'Content/Generated/.DS_Store': 'finder',
        'Content/Generated/Maps/Stage.umap': 'map',
      });

      const path = yield* Path.Path;
      const digests = yield* contentDigests(path.join(root, 'Content'));

      assert.deepStrictEqual(pathsOf(digests), ['Generated/Maps/Stage.umap']);
    });
  });

  it.effect('contentDigests follows no symbolic link out of the folder, and passes over a dangling one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Content/Generated/Maps/Stage.umap': 'map',
        'Outside/Secret.uasset': 'outside',
      });

      yield* fileSystem.symlink(path.join(root, 'Outside/Secret.uasset'), path.join(root, 'Content/Generated/Linked.uasset'));
      yield* fileSystem.symlink(path.join(root, 'Outside'), path.join(root, 'Content/LinkedFolder'));
      yield* fileSystem.symlink(path.join(root, 'Nowhere'), path.join(root, 'Content/Dangling.uasset'));

      const digests = yield* contentDigests(path.join(root, 'Content'));

      assert.deepStrictEqual(pathsOf(digests), ['Generated/Maps/Stage.umap']);
    });
  });

  it.effect('contentDigests learns the own type of an entry the listing types Unknown: a file is digested, a folder walked, a link passed over', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'Content/Generated/Maps/Stage.umap': 'map',
        'Content/Generated/Meshes/SM_Truss.uasset': 'truss',
        'Outside/Secret.uasset': 'outside',
      });

      yield* fileSystem.symlink(path.join(root, 'Outside/Secret.uasset'), path.join(root, 'Content/Generated/Linked.uasset'));
      yield* fileSystem.symlink(path.join(root, 'Outside'), path.join(root, 'Content/LinkedFolder'));

      const digests = yield* contentDigests(path.join(root, 'Content')).pipe(Effect.provideService(FileSystem.FileSystem, listingUnknown(fileSystem)));

      assert.deepStrictEqual(pathsOf(digests), ['Generated/Maps/Stage.umap', 'Generated/Meshes/SM_Truss.uasset']);
      assert.deepStrictEqual(HashMap.get(digests, 'Generated/Maps/Stage.umap'), Option.some(MAP_DIGEST));
    });
  });

  it.effect('contentDigests fails with ContentUnreadable, naming the folder and the cause, where an entry the listing types Unknown cannot be looked at', () => {
    return Effect.gen(function* () {
      const unlookable = FileSystem.makeNoop({
        exists: () => {
          return Effect.succeed(true);
        },
        readDirectoryEntries: () => {
          return Effect.succeed([
            {
              name: 'Stage.umap',
              type: 'Unknown',
            },
          ]);
        },
      });

      const failure = yield* contentDigests('Content').pipe(Effect.provideService(FileSystem.FileSystem, unlookable), Effect.flip);

      assert.strictEqual(failure._tag, 'ContentUnreadable');
      assert.isTrue(pipe(failure.message, String.startsWith('The content in Content could not be read: ')));
      assert.include(failure.message, 'lstat');
    });
  });

  it.effect('contentDigests digests nothing where the folder is missing, as before a first run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const digests = yield* contentDigests(path.join(root, 'Content'));

      assert.isTrue(HashMap.isEmpty(digests));
    });
  });

  it.effect('contentDigests fails with ContentUnreadable, naming the folder and the cause, where the folder cannot be read', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        Content: 'a file where the folder should be',
      });

      const folder = path.join(root, 'Content');
      const failure = yield* Effect.flip(contentDigests(folder));

      assert.strictEqual(failure._tag, 'ContentUnreadable');
      assert.strictEqual(failure[CliError.userMessage], failure.message);
      assert.isTrue(pipe(failure.message, String.startsWith(`The content in ${folder} could not be read: `)));
    });
  });
});
