import { absentWhenUnreadable, existsWhenReadable } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { relativeWithin } from '#src/shared/model/path-containment.ts';

/**
 * Whether a folder holds the file of the given path relative to it; one that cannot be read holds none.
 */
export const folderHolds = Effect.fnUntraced(function* (folder: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* existsWhenReadable(fileSystem.exists(path.join(folder, file)));
});

/**
 * A path as the file system resolves it, every symbolic link followed; none for a path that is missing, cannot be read
 * or loops (`absentWhenUnreadable`), and a defect for any other failure.
 */
const realPath = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return absentWhenUnreadable(fileSystem.realPath(file));
  });
};

/**
 * The path of a file relative to a folder, both where the file system puts them, so a link out of the folder is not
 * followed; none for a file that is no regular file or lies outside the folder.
 */
export const regularFileWithin = Effect.fnUntraced(function* (folder: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const regular = yield* absentWhenUnreadable(fileSystem.stat(file)).pipe(
    Effect.map((info) => {
      return Option.exists(info, (found) => {
        return found.type === 'File';
      });
    }),
  );

  const realFolder = yield* realPath(folder);
  const realFile = yield* realPath(file);

  if (!regular || Option.isNone(realFolder) || Option.isNone(realFile)) {
    return Option.none<string>();
  }

  return relativeWithin(path, realFile.value, realFolder.value);
});
