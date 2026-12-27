import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Option, Path, type PlatformError } from 'effect';

/**
 * Whether a folder or one above it holds a `.git` entry, of any kind.
 */
const holdsGitEntry = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<boolean, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entry = yield* absentWhenMissing(fileSystem.lstat(path.join(folder, '.git')));
  const parent = path.dirname(folder);

  if (Option.isSome(entry)) {
    return true;
  }

  if (parent === folder) {
    return false;
  }

  return yield* holdsGitEntry(parent);
});

/**
 * Whether the real path of a folder, or any folder above it, holds a `.git` entry: a folder, a file or a link,
 * whatever it is worth to git. It asks the file system and never git, so it answers where git refuses, in any language.
 * It does not follow what bounds git's own search, `GIT_CEILING_DIRECTORIES` and a file system boundary: it is true
 * there although git says it is in no repository. Nor does it read `GIT_DIR`, which names a repository that needs no
 * entry. Fails with the file system's `PlatformError` where it cannot look, never answering false.
 */
export const isUnderGitEntry = Effect.fn('isUnderGitEntry')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const real = yield* fileSystem.realPath(folder);

  return yield* holdsGitEntry(real);
});
