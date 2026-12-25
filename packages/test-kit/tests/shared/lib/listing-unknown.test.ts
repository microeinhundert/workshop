import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, String } from 'effect';

import { failingFileSystem } from '#src/shared/lib/failing-file-system.ts';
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

  it.effect.each([
    {
      call: (fileSystem: FileSystem.FileSystem) => {
        return fileSystem.exists('/any');
      },
      method: 'exists',
      wrapped: failingFileSystem('exists', 'PermissionDenied'),
    },
    {
      call: (fileSystem: FileSystem.FileSystem) => {
        return fileSystem.readFileString('/any');
      },
      method: 'readFileString',
      wrapped: failingFileSystem('readFileString', 'PermissionDenied'),
    },
    {
      call: (fileSystem: FileSystem.FileSystem) => {
        return fileSystem.writeFileString('/any', '');
      },
      method: 'writeFileString',
      wrapped: failingFileSystem('writeFileString', 'PermissionDenied'),
    },
  ])("keeps the wrapped file system's own $method, which reads no listing", ({ call, method, wrapped }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(call(listingUnknown(wrapped)));

      assert.strictEqual(failure.reason._tag, 'PermissionDenied');
      assert.strictEqual(failure.reason.method, method);
    });
  });
});
