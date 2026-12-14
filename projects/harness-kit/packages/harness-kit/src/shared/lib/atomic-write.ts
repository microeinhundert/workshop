import { Effect, FileSystem, Option, Path } from 'effect';

import { absentWhenMissing } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * How {@link writeFileAtomic} writes a file.
 */
export interface AtomicWrite {
  /**
   * The folder the temporary file is made in, which must lie on the file's file system; the file's own folder where
   * none is given. Name another where readers list the file's folder and must never meet the temporary file.
   */
  readonly directory?: string;
}

/**
 * The first value past the permission bits of a mode: what lies below it is the permissions, what lies above the file's
 * type.
 */
const PERMISSION_LIMIT = 0o1_0000;

/**
 * The permission bits of the file as it stands; none when it does not exist.
 */
const modeOf = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenMissing(fileSystem.stat(file));

  return Option.map(info, (found) => {
    return found.mode % PERMISSION_LIMIT;
  });
});

/**
 * Writes a file atomically: the text goes into a temporary file that is then renamed over the file, so a reader sees
 * the old text or the new one, never a part of either, and a write that fails or is killed half way leaves the old file
 * as it was. A file that exists keeps its permission bits. The temporary file is removed with the write, whatever its
 * end.
 */
export const writeFileAtomic = Effect.fn('writeFileAtomic')(function* (file: string, text: string, options: AtomicWrite = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const mode = yield* modeOf(file);

  const temporary = yield* fileSystem.makeTempFileScoped({
    directory: options.directory ?? path.dirname(file),
  });

  yield* fileSystem.writeFileString(temporary, text);

  if (Option.isSome(mode)) {
    yield* fileSystem.chmod(temporary, mode.value);
  }

  yield* fileSystem.rename(temporary, file);
}, Effect.scoped);
