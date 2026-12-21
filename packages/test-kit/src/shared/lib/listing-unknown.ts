import { Array, Effect, type FileSystem } from 'effect';

import { overridingFileSystem } from '#src/shared/lib/overriding-file-system.ts';

/**
 * The given file system, except that its listing cannot tell what an entry is, as some file systems answer: every entry
 * of `readDirectoryEntries` is `Unknown`, so code that walks a folder must look at each entry itself.
 *
 * Only `glob` of the derived methods reads the listing, so `overridingFileSystem` builds it again over the changed
 * listing and keeps the other five as the wrapped system has them (a scripted `readFileString` failure stays). The
 * wrapped system's own override of `glob` is replaced too, since `glob` is built again over the new listing.
 */
export const listingUnknown = (fileSystem: FileSystem.FileSystem): FileSystem.FileSystem => {
  return overridingFileSystem(fileSystem, {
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
  });
};
