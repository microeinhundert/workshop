import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path } from 'effect';

import { markedFiles } from '#src/shared/api/marked-files.ts';
import { type FileTree, fileTree } from '#tests/helpers/file-tree.ts';

/**
 * The files every case searches: three that carry the marker on a line of its own, and files that only look like it
 * (the marker quoted inside a line, a longer marker that starts with the same name, no marker at all) or sit where the
 * search does not look (an installed package, a hidden folder).
 */
const FILES: FileTree = {
  '.cache/hidden.ts': '// @node-only: a file of a hidden folder.\n',
  'docs/guide.md': '// @node-only: a guide outside src/ that carries the marker.\n',
  'node_modules/dependency/index.ts': '// @node-only: a file of an installed package.\n',
  'src/longer.ts': '// @node-only-ish: another marker, which starts with the same name.\nexport {};\n',
  'src/marked.ts': '// @node-only: runs a child process.\nexport {};\n',
  'src/nested/bare.ts': 'export {};\n// @node-only\n',
  'src/plain.ts': 'export {};\n',
  'src/quoted.ts': "export const MARKER = '// @node-only';\n",
};

/**
 * The file system whose listing cannot tell what an entry is, as some file systems answer: every entry is `Unknown`.
 * The kit's `listingUnknown` of `@microeinhundert/test-kit` is out of this `config` package's reach; built as it is:
 * `glob`, the one derived method that reads the listing, is built again by `FileSystem.make` over the changed listing,
 * and the wrapped system's other methods are kept, where `FileSystem.make` alone would discard an override of one.
 */
const listingUnknown = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  /**
   * The wrapped system's listing, every entry typed `Unknown`.
   */
  const readDirectoryEntries: FileSystem.FileSystem['readDirectoryEntries'] = (folder) => {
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
  };

  return FileSystem.FileSystem.of({
    ...fileSystem,
    glob: FileSystem.make({
      ...fileSystem,
      readDirectoryEntries,
    }).glob,
    readDirectoryEntries,
  });
};

layer(NodeServices.layer)('markedFiles', (it) => {
  it.effect('finds the files with a line that starts with the marker, by their path from the folder, in alphabetical order', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree(FILES);

      const found = yield* markedFiles({
        folder: root,
        marker: 'node-only',
      });

      assert.deepStrictEqual(found, ['docs/guide.md', 'src/marked.ts', 'src/nested/bare.ts']);
    });
  });

  it.effect('searches only the folder it is given', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* fileTree(FILES);

      const found = yield* markedFiles({
        folder: path.join(root, 'src'),
        marker: 'node-only',
      });

      assert.deepStrictEqual(found, ['marked.ts', 'nested/bare.ts']);
    });
  });

  it.effect('finds no file for a marker none carries', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree(FILES);

      const found = yield* markedFiles({
        folder: root,
        marker: 'public-surface',
      });

      assert.deepStrictEqual(found, []);
    });
  });

  it.effect('fails for a marker that is not a name of lower-case words joined by hyphens', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree(FILES);

      const failure = yield* Effect.flip(
        markedFiles({
          folder: root,
          marker: 'Node_Only',
        }),
      );

      assert.strictEqual(failure._tag, 'MarkerNameInvalid');
      assert.strictEqual(failure.message, 'The marker `Node_Only` is not a name: write lower-case words joined by hyphens, such as `node-only`.');
    });
  });

  it.effect('fails with the platform error for a folder that does not exist', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* fileTree({});

      const failure = yield* markedFiles({
        folder: path.join(root, 'missing'),
        marker: 'node-only',
      }).pipe(Effect.catchTag('MarkerNameInvalid', Effect.die), Effect.flip);

      assert.strictEqual(failure._tag, 'PlatformError');
      assert.strictEqual(failure.reason._tag, 'NotFound');
    });
  });

  it.effect('follows no symbolic link: one to a folder above, and one to nothing, are passed over', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileTree(FILES);

      yield* fileSystem.symlink(root, path.join(root, 'src', 'above'));
      yield* fileSystem.symlink(path.join(root, 'gone.ts'), path.join(root, 'src', 'dangling.ts'));
      yield* fileSystem.symlink(path.join(root, 'src', 'marked.ts'), path.join(root, 'src', 'linked.ts'));

      const found = yield* markedFiles({
        folder: path.join(root, 'src'),
        marker: 'node-only',
      });

      assert.deepStrictEqual(found, ['marked.ts', 'nested/bare.ts']);
    });
  });

  it.effect('learns the own type of an entry the listing types Unknown: a file is read, a folder searched, a link passed over', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fileTree(FILES);

      yield* fileSystem.symlink(root, path.join(root, 'src', 'above'));
      yield* fileSystem.symlink(path.join(root, 'src', 'marked.ts'), path.join(root, 'src', 'linked.ts'));

      const found = yield* markedFiles({
        folder: path.join(root, 'src'),
        marker: 'node-only',
      }).pipe(Effect.provideService(FileSystem.FileSystem, listingUnknown(fileSystem)));

      assert.deepStrictEqual(found, ['marked.ts', 'nested/bare.ts']);
    });
  });

  it.effect('fails with the platform error where an entry the listing types Unknown cannot be looked at', () => {
    return Effect.gen(function* () {
      const unlookable = FileSystem.makeNoop({
        readDirectoryEntries: () => {
          return Effect.succeed([
            {
              name: 'marked.ts',
              type: 'Unknown',
            },
          ]);
        },
      });

      const failure = yield* markedFiles({
        folder: 'src',
        marker: 'node-only',
      }).pipe(Effect.catchTag('MarkerNameInvalid', Effect.die), Effect.provideService(FileSystem.FileSystem, unlookable), Effect.flip);

      assert.strictEqual(failure._tag, 'PlatformError');
      assert.strictEqual(failure.reason._tag, 'NotFound');
      assert.strictEqual(failure.reason.method, 'lstat');
    });
  });
});
