import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, String } from 'effect';

import { listingUnknown } from '#src/shared/lib/listing-unknown.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * The given file system, except that its listing calls every entry a file, a folder too.
 */
const listingFiles = (fileSystem: FileSystem.FileSystem) => {
  return FileSystem.make({
    ...fileSystem,
    readDirectoryEntries: (folder) => {
      return fileSystem.readDirectoryEntries(folder).pipe(
        Effect.map(
          Array.map(({ name }): FileSystem.DirectoryEntry => {
            return {
              name,
              type: 'File',
            };
          }),
        ),
      );
    },
  });
};

layer(NodeServices.layer)('Listing unknown', (it) => {
  it.effect('lists the names of the file system it wraps, each typed Unknown', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        'nested/two.ts': 'export {};',
        'one.ts': 'export {};',
      });

      const entries = yield* listingUnknown(fileSystem).readDirectoryEntries(root);

      assert.deepStrictEqual(
        Array.sortWith(
          entries,
          ({ name }) => {
            return name;
          },
          String.Order,
        ),
        [
          {
            name: 'nested',
            type: 'Unknown',
          },
          {
            name: 'one.ts',
            type: 'Unknown',
          },
        ],
      );
    });
  });

  it.effect('lists for glob too, which then looks at each entry itself and finds a folder the wrapped listing calls a file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const root = yield* temporaryDirectory({
        'nested/two.ts': 'export {};',
        'one.ts': 'export {};',
      });

      const typedFiles = listingFiles(fileSystem);

      const wrongly = yield* typedFiles.glob('**', {
        root,
      });

      const looked = yield* listingUnknown(typedFiles).glob('**', {
        root,
      });

      assert.deepStrictEqual(Array.sort(wrongly, String.Order), ['nested', 'one.ts']);
      assert.deepStrictEqual(Array.sort(looked, String.Order), ['nested', 'nested/two.ts', 'one.ts']);
    });
  });
});
