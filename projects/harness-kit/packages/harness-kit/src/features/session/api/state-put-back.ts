import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, type PlatformError } from 'effect';

import { FOLDER_MODE, trusted } from '#src/features/session/api/state-entry.ts';
import type { StateEntryRefused } from '#src/features/session/model/session-failures.ts';

/**
 * The type of an entry, read without following a symbolic link; none for a missing entry.
 */
const typeOf = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenMissing(fileSystem.lstat(entry));

  return Option.map(info, ({ type }) => {
    return type;
  });
});

/**
 * Moves an entry to a place by renaming it, but not over an entry already there: the session's own entry is kept.
 * Unlike a link, the check and the rename leave a window in which an entry may appear and be replaced, which only a
 * file on a file system that refuses links runs into, and an entry that is no file, which the kit never writes.
 */
const renameUnlessPresent = Effect.fnUntraced(function* (from: string, to: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const present = yield* absentWhenMissing(fileSystem.lstat(to));

  if (Option.isNone(present)) {
    yield* fileSystem.rename(from, to);
  }
});

/**
 * Links a file to its new place, which fails where an entry of that name exists (the session's entry stays); where the
 * file system refuses links (`PermissionDenied`, or `Unknown` for a code Effect has no reason for), the file is renamed
 * there unless an entry is present. Any other failure stays one, a missing entry above all: another sweep has taken the
 * folder the link leads to, and the session may be making it anew, so nothing is renamed into it.
 */
const linkFile = Effect.fnUntraced(function* (from: string, to: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const renamed = Function.constant(renameUnlessPresent(from, to));

  yield* fileSystem.link(from, to).pipe(
    Effect.catchReason('PlatformError', 'AlreadyExists', Function.constant(Effect.void)),
    Effect.catchReasons('PlatformError', {
      PermissionDenied: renamed,
      Unknown: renamed,
    }),
  );
});

/**
 * Makes a folder at a place unless one is there, and fails with `StateEntryRefused` where what is there is a symbolic
 * link or another thing the kit may not use, so nothing is moved through it.
 */
const makeFolderAt = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .makeDirectory(folder, {
      mode: FOLDER_MODE,
    })
    .pipe(Effect.catchReason('PlatformError', 'AlreadyExists', Function.constant(Effect.void)));

  yield* trusted(folder, 'Directory');
});

/**
 * Moves each entry of a folder by its name, one after the other. An entry that cannot be moved keeps no other from its
 * place: all are tried, and the first failure is the answer.
 */
const moveEntries = Effect.fnUntraced(function* <Failure, Requirements>(folder: string, move: (name: string) => Effect.Effect<void, Failure, Requirements>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(folder);

  const [, failures] = yield* Effect.partition(names, move, {
    concurrency: 1,
  });

  if (Array.isReadonlyArrayNonEmpty(failures)) {
    return yield* Effect.fail(Array.headNonEmpty(failures));
  }
});

/**
 * Puts what a folder set aside holds back under its session's name, without ever replacing an entry the session has
 * made: a folder is made at the new place (never renamed over it) and what the old one held is moved into it entry by
 * entry, a folder that both hold merged the same way; a file is linked there, which fails where an entry of that name
 * exists, so the session's entry stays as it wrote it even where it appeared between the sweep's look and the move; a
 * file system that refuses links, and a symbolic link, get a rename that first looks for the entry
 * ({@link renameUnlessPresent}).
 *
 * An entry is removed only once it stands at its new place, and a folder only once it is empty, never with what it
 * holds. So wherever this fails or is stopped, what is not at its new place is still at the old one, and running it
 * again, in this sweep or another at the same time, moves the rest.
 */
export const putBack = Effect.fnUntraced(function* (from: string, to: string): Effect.fn.Return<void, PlatformError.PlatformError | StateEntryRefused, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const type = yield* typeOf(from);

  if (Option.contains(type, 'Directory')) {
    yield* makeFolderAt(to);

    yield* moveEntries(from, (name) => {
      return putBack(path.join(from, name), path.join(to, name));
    });
  } else if (Option.contains(type, 'File')) {
    yield* linkFile(from, to);
  } else {
    yield* renameUnlessPresent(from, to);
  }

  yield* fileSystem.remove(from, {
    force: true,
  });
});
