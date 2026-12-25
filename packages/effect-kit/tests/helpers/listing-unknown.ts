import { Array, Effect, FileSystem } from 'effect';

/**
 * The file system whose listing cannot tell what an entry is, as some file systems answer: every entry is `Unknown`.
 * The kit's `listingUnknown` of `@microeinhundert/test-kit` is out of this `config` package's reach; built as it is:
 * `glob`, the one derived method that reads the listing, is built again by `FileSystem.make` over the changed listing,
 * and the wrapped system's other methods are kept, where `FileSystem.make` alone would discard an override of one.
 */
export const listingUnknown = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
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
