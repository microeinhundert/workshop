import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Order, Path, PlatformError, Record, String } from 'effect';

import { filesAndLinksBelow, filesBelow, folderEntries } from '#src/shared/lib/folder-walk.ts';
import { listingUnknown } from '#tests/helpers/listing-unknown.ts';

/**
 * A folder with two files, one of them in a folder of its own, and three links: to a file, to a folder above and to
 * nothing.
 */
const linkedFolder = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.makeDirectory(path.join(root, 'nested', 'deeper'), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(path.join(root, 'one.ts'), '');
  yield* fileSystem.writeFileString(path.join(root, 'nested', 'deeper', 'two.ts'), '');
  yield* fileSystem.symlink(path.join(root, 'one.ts'), path.join(root, 'linked.ts'));
  yield* fileSystem.symlink(root, path.join(root, 'nested', 'above'));
  yield* fileSystem.symlink(path.join(root, 'gone.ts'), path.join(root, 'dangling.ts'));

  return root;
});

/**
 * Entries as `<name>: <type>`, in alphabetical order.
 */
const typesOf = (entries: readonly FileSystem.DirectoryEntry[]) => {
  return Array.sort(
    Array.map(entries, ({ name, type }) => {
      return `${name}: ${type}`;
    }),
    Order.String,
  );
};

/**
 * The entries of {@link linkedFolder}, each of its own type.
 */
const OWN_TYPES = ['dangling.ts: SymbolicLink', 'linked.ts: SymbolicLink', 'nested: Directory', 'one.ts: File'];

/**
 * A failure of the platform's file system.
 */
const platformFailure = (tag: 'NotFound' | 'PermissionDenied', method: string) => {
  return PlatformError.systemError({
    _tag: tag,
    method,
    module: 'FileSystem',
  });
};

/**
 * A file system that lists the given folders and holds nothing else: every other folder, and every entry looked at, is
 * gone.
 */
const listing = (folders: { readonly [folder: string]: readonly FileSystem.DirectoryEntry[] }) => {
  return FileSystem.makeNoop({
    lstat: () => {
      return Effect.fail(platformFailure('NotFound', 'lstat'));
    },
    readDirectoryEntries: (folder) => {
      return Effect.fromOption(Record.get(folders, folder), () => {
        return platformFailure('NotFound', 'readDirectoryEntries');
      });
    },
  });
};

layer(NodeServices.layer)('A walk of a folder', (it) => {
  it.effect('lists the entries of a folder with the type of each, a link being a link', () => {
    return Effect.gen(function* () {
      const root = yield* linkedFolder;
      const entries = yield* folderEntries(root);

      assert.deepStrictEqual(typesOf(entries), OWN_TYPES);
    });
  });

  it.effect('learns the own type of an entry the listing cannot type', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const root = yield* linkedFolder;
      const entries = yield* folderEntries(root).pipe(Effect.provideService(FileSystem.FileSystem, listingUnknown(fileSystem)));

      assert.deepStrictEqual(typesOf(entries), OWN_TYPES);
    });
  });

  it.effect('finds the files below a folder by their path from it, with / between its parts, and follows no link', () => {
    return Effect.gen(function* () {
      const root = yield* linkedFolder;
      const files = yield* filesBelow(root);

      assert.deepStrictEqual(Array.sort(files, Order.String), ['nested/deeper/two.ts', 'one.ts']);
    });
  });

  it.effect('neither lists nor finds an entry whose name is left out', () => {
    return Effect.gen(function* () {
      const root = yield* linkedFolder;

      const files = yield* filesBelow(root, (name) => {
        return !String.startsWith(name, 'nested');
      });

      assert.deepStrictEqual(files, ['one.ts']);
    });
  });

  it.effect('finds the files and the links below a folder, a link by its own path and never followed', () => {
    return Effect.gen(function* () {
      const root = yield* linkedFolder;
      const found = yield* filesAndLinksBelow(root);

      assert.deepStrictEqual(Array.sort(found, Order.String), ['dangling.ts', 'linked.ts', 'nested/above', 'nested/deeper/two.ts', 'one.ts']);
    });
  });

  it.effect('finds nothing in a folder, and nothing of an entry, that is gone since its folder was listed', () => {
    return Effect.gen(function* () {
      const files = yield* filesBelow('src').pipe(
        Effect.provideService(
          FileSystem.FileSystem,
          listing({
            src: [
              {
                name: 'gone',
                type: 'Directory',
              },
              {
                name: 'gone.ts',
                type: 'Unknown',
              },
              {
                name: 'one.ts',
                type: 'File',
              },
            ],
          }),
        ),
      );

      assert.deepStrictEqual(files, ['one.ts']);
    });
  });

  it.effect('fails with the platform error where the folder itself is not there', () => {
    return Effect.gen(function* () {
      const failure = yield* filesBelow('src').pipe(Effect.provideService(FileSystem.FileSystem, listing({})), Effect.flip);

      assert.strictEqual(failure.reason._tag, 'NotFound');
      assert.strictEqual(failure.reason.method, 'readDirectoryEntries');
    });
  });

  it.effect('fails with the platform error where an entry the listing cannot type cannot be looked at', () => {
    return Effect.gen(function* () {
      const unlookable = FileSystem.makeNoop({
        lstat: () => {
          return Effect.fail(platformFailure('PermissionDenied', 'lstat'));
        },
        readDirectoryEntries: () => {
          return Effect.succeed([
            {
              name: 'one.ts',
              type: 'Unknown',
            },
          ]);
        },
      });

      const failure = yield* filesBelow('src').pipe(Effect.provideService(FileSystem.FileSystem, unlookable), Effect.flip);

      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
      assert.strictEqual(failure.reason.method, 'lstat');
    });
  });
});
