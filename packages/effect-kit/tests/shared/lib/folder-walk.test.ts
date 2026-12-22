import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Order, Path, String } from 'effect';

import { filesBelow, folderEntries } from '#src/shared/lib/folder-walk.ts';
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

  it.effect('fails with the platform error where an entry the listing cannot type cannot be looked at', () => {
    return Effect.gen(function* () {
      const unlookable = FileSystem.makeNoop({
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

      assert.strictEqual(failure.reason._tag, 'NotFound');
      assert.strictEqual(failure.reason.method, 'lstat');
    });
  });
});
