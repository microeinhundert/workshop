// @node-only: reads and writes files of the machine, which only Node can.

import { Array, Clock, Duration, Effect, FileSystem, Formatter, Option, Path, pipe, Predicate, String } from 'effect';

import { absentWhenMissing, absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { randomToken } from '#src/shared/lib/random-token.ts';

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
 * The start of the name of every temporary file of {@link writeFileAtomic}: hidden, and this function's own, so one a
 * killed write left behind is told from every other file of its folder.
 */
export const TEMPORARY_PREFIX = '.atomic-write-tmp-';

/**
 * How long ago a temporary file must have been written before a later write into its folder removes it as left
 * behind: far longer than any write takes, so the temporary file of a write that still goes on is never removed.
 */
const LEFTOVER_AGE = Duration.hours(1);

/**
 * The first value past the permission bits of a mode: what lies
 * below it is the permissions, what lies above the file's type.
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
 * The name of a temporary file for a file of the given name: {@link TEMPORARY_PREFIX},
 * the file's name and a token no other write has (`randomToken`).
 */
const temporaryName = (name: string) => {
  return Effect.map(randomToken, (token) => {
    return `${TEMPORARY_PREFIX}${name}.${token}`;
  });
};

/**
 * Logs that a temporary file left behind could not be removed, at the debug level.
 */
const leftoverKept = (file: string, problem: string) => {
  return Effect.logDebug('temporary_file_not_removed').pipe(
    Effect.annotateLogs({
      file,
      problem,
    }),
  );
};

/**
 * Removes a temporary file of the folder when it is a file last written longer than {@link LEFTOVER_AGE} ago, read
 * without following a symbolic link; one that cannot be read or removed stays, with a line in the debug log.
 */
const removeLeftover = Effect.fnUntraced(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const now = yield* Clock.currentTimeMillis;
    const info = yield* absentWhenUnreadable(fileSystem.lstat(file));

    const isLeftBehind = pipe(
      info,
      Option.filter((found) => {
        return found.type === 'File';
      }),
      Option.flatMap((found) => {
        return found.mtime;
      }),
      Option.exists((written) => {
        return now - written.getTime() > Duration.toMillis(LEFTOVER_AGE);
      }),
    );

    if (isLeftBehind) {
      yield* fileSystem.remove(file, {
        force: true,
      });
    }
  },
  (effect, file) => {
    return effect.pipe(
      Effect.catch((error) => {
        return leftoverKept(file, Formatter.format(error));
      }),
      Effect.catchDefect((defect) => {
        return leftoverKept(file, Formatter.format(defect));
      }),
    );
  },
);

/**
 * Removes the temporary files that writes killed half way left in the folder
 * ({@link removeLeftover}); a folder that cannot be listed is left as it is.
 */
const removeLeftovers = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(directory));

  const leftovers = pipe(names, Option.getOrElse(Array.empty<string>), Array.filter(String.startsWith(TEMPORARY_PREFIX)));

  yield* Effect.forEach(
    leftovers,
    (name) => {
      return removeLeftover(path.join(directory, name));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Removes the temporary file of a write that ended, where the write did not
 * rename it away; one that cannot be removed stays, with a line in the debug log.
 */
const removeTemporary = Effect.fnUntraced(
  function* (temporary: string) {
    const fileSystem = yield* FileSystem.FileSystem;

    yield* fileSystem.remove(temporary, {
      force: true,
    });
  },
  (effect, temporary) => {
    return Effect.catch(effect, (error) => {
      return leftoverKept(temporary, Formatter.format(error));
    });
  },
);

/**
 * Creates the temporary file of a write, empty, which fails where a file of its name exists, so no write ever writes
 * into the temporary file of another; it is removed when the scope closes, whatever the end of the write, and a rename
 * has moved it away by then where the write went well. The acquire only creates the file (the text is written after,
 * in the write's own step). The removal is registered only once `open` has succeeded: registering it before would
 * delete another writer's file where `open` fails with `AlreadyExists`. So a failure after the file exists and before
 * the registration leaves it behind: the platform's `open` closes its descriptor with `Effect.orDie`, so a close that
 * fails dies after the `wx` file was created. That file stays until {@link removeLeftovers} removes it, once it is an
 * hour old. One that cannot be removed stays too, with a line in the debug log, for a later write to remove.
 */
const temporaryFile = Effect.fnUntraced(function* (directory: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const temporaryBase = yield* temporaryName(name);
  const temporary = path.join(directory, temporaryBase);

  yield* Effect.acquireRelease(
    Effect.scoped(
      fileSystem.open(temporary, {
        flag: 'wx',
      }),
    ),
    () => {
      return removeTemporary(temporary);
    },
  );

  return temporary;
});

/**
 * Writes the content of a file, a text or bytes.
 */
const writeContent = Effect.fnUntraced(function* (file: string, content: string | Uint8Array) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (Predicate.isString(content)) {
    return yield* fileSystem.writeFileString(file, content);
  }

  return yield* fileSystem.writeFile(file, content);
});

/**
 * Writes a file atomically, from a text or from bytes: the content goes into a temporary file that is then
 * renamed over the file, so a reader sees the old content or the new one, never a part of either, and a
 * write that fails half way leaves the old file as it was. A file that exists keeps its permission bits; a
 * symbolic link at the file's place is replaced by the file, never written through, so a caller that
 * writes through links names the link's real path. The temporary file is one file in the file's folder (or
 * `directory`), named `.atomic-write-tmp-<name>.<random>` and removed with the write, whatever its end;
 * one a killed write left behind is removed by a later write into the folder, once it is an hour old.
 */
export const writeFileAtomic = Effect.fn('writeFileAtomic')(function* (file: string, content: string | Uint8Array, options: AtomicWrite = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = options.directory ?? path.dirname(file);
  const mode = yield* modeOf(file);

  yield* removeLeftovers(directory);
  const temporary = yield* temporaryFile(directory, path.basename(file));

  yield* writeContent(temporary, content);

  if (Option.isSome(mode)) {
    yield* fileSystem.chmod(temporary, mode.value);
  }

  yield* fileSystem.rename(temporary, file);
}, Effect.scoped);
