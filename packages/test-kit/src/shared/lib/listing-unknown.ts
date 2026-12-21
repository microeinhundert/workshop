import { Array, Effect, FileSystem } from 'effect';

/**
 * The given file system, except that its listing cannot tell what an entry is, as some file systems answer: every entry
 * of `readDirectoryEntries` is `Unknown`, so code that walks a folder must look at each entry itself.
 *
 * Of the six methods `FileSystem.make` derives, only `glob` reads the listing (with `stat` and `readLink`); `exists`
 * reads `access`, `readFileString` `readFile`, `stream` and `sink` `open`, and `writeFileString` `writeFile`. A spread
 * alone would keep `glob` on the wrapped system's own listing, and `FileSystem.make` alone would build all six again
 * and so discard the wrapped system's own override of any of them (a scripted `readFileString` failure). So `glob`
 * alone is built again, by `FileSystem.make` over the changed listing, and the other five stay the wrapped system's.
 * The wrapped system's own override of `glob` is replaced too, since `glob` is built again over the new listing.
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
