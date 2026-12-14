import { Array, Clock, Duration, Effect, FileSystem, Function, Option, Path, pipe, Predicate } from 'effect';

import { placeOf, requireUsable, type SessionCall, trusted } from '#src/features/session/api/state-entry.ts';
import { CHECKED_MARKS } from '#src/features/session/api/worktree-marks.ts';
import { type ListedEntry, staleEntries } from '#src/features/session/model/stale-entries.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * How long nothing must have written a session's state before a sweep removes it.
 */
export const SWEEP_AGE = Duration.days(14);

/**
 * How many sessions' state one sweep removes at most, so a session start stays short where much has piled up; the
 * next starts take the rest.
 */
const SWEEP_LIMIT = 32;

/**
 * How many entries a sweep looks at or removes at once.
 */
const SWEEP_CONCURRENCY = 16;

/**
 * The folders beside the sessions' that every session shares, which no sweep removes.
 */
const SHARED_FOLDERS = [CHECKED_MARKS];

/**
 * The time an entry was last modified, in epoch milliseconds, read without following a symbolic link; none when the
 * entry is gone, cannot be read or has no such time.
 */
const modifiedAt = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.lstat(entry));

  return Option.flatMap(info, (found) => {
    return Option.map(found.mtime, (time) => {
      return time.getTime();
    });
  });
});

/**
 * Whether the entry is a folder of the user's own, read without following a symbolic link: a link, a file, a folder of
 * another user (`requireUsable`) and an entry that is gone or cannot be read are not.
 */
const isOwnFolder = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.lstat(entry));

  if (Option.isNone(info)) {
    return false;
  }

  return yield* Effect.isSuccess(requireUsable(entry, info.value, 'Directory'));
});

/**
 * The times a folder and everything directly in it were last modified, so one entry written inside dates the whole
 * folder. None at all where the folder cannot be listed or one of the times cannot be read: such an entry may have been
 * written a moment ago.
 */
const writtenTimes = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* absentWhenUnreadable(fileSystem.readDirectory(folder));

  if (Option.isNone(names)) {
    return Array.empty<number>();
  }

  const entries = Array.map(names.value, (entry) => {
    return path.join(folder, entry);
  });

  const times = yield* Effect.forEach([folder, ...entries], modifiedAt, {
    concurrency: SWEEP_CONCURRENCY,
  });

  return pipe(times, Option.all, Option.getOrElse(Array.empty<number>));
});

/**
 * A folder beside the session's own as a sweep lists it: its name with the times something wrote it
 * ({@link writtenTimes}), without which it is kept. None for anything that is no folder of the user's own.
 */
const listedFolder = Effect.fnUntraced(function* (parent: string, name: string) {
  const path = yield* Path.Path;
  const folder = path.join(parent, name);
  const isOwn = yield* isOwnFolder(folder);

  if (!isOwn) {
    return Option.none<ListedEntry>();
  }

  const modified = yield* writtenTimes(folder);

  return Option.some<ListedEntry>({
    modified,
    name,
  });
});

/**
 * The folder that holds the session's own beside those of the other sessions, with the name of the session's own; none
 * where a folder above the session's is missing or not the kit's to use (`trusted`), so there is nothing to sweep.
 */
const sessionsFolder = Effect.fnUntraced(function* (call: SessionCall) {
  const path = yield* Path.Path;
  const place = yield* placeOf(call, '.');

  const above = yield* Effect.forEach(
    Array.filter(place.folders, (folder) => {
      return folder !== place.session;
    }),
    (folder) => {
      return trusted(folder, 'Directory');
    },
    {
      concurrency: 1,
    },
  );

  if (!Array.every(above, Predicate.isTruthy)) {
    return Option.none();
  }

  return Option.some({
    own: path.basename(place.session),
    parent: path.dirname(place.session),
  });
});

/**
 * Removes the named folders of a folder, each with what it holds and never through a symbolic link; one that is gone
 * before its turn is no failure.
 */
const removeFolders = Effect.fnUntraced(function* (parent: string, names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem
        .remove(path.join(parent, name), {
          recursive: true,
        })
        .pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.void)));
    },
    {
      concurrency: SWEEP_CONCURRENCY,
      discard: true,
    },
  );
});

/**
 * Removes the state of the other sessions beside the call's that nothing wrote for {@link SWEEP_AGE}, at most
 * {@link SWEEP_LIMIT} of them, the one written longest ago first; how many it removed. It looks only at the folders
 * directly beside the session's own, in the kit's folder the session's state lives in, and only where that folder is
 * the kit's to use; it never removes the call's own session, the folders every session shares, a file, a symbolic
 * link or a folder of another user, and removing a folder never follows a link inside it.
 */
export const sweepSessions = Effect.fnUntraced(function* (call: SessionCall) {
  const fileSystem = yield* FileSystem.FileSystem;
  const sessions = yield* sessionsFolder(call);

  if (Option.isNone(sessions)) {
    return 0;
  }

  const { own, parent } = sessions.value;
  const names = yield* fileSystem.readDirectory(parent);

  const listing = yield* Effect.forEach(
    names,
    (name) => {
      return listedFolder(parent, name);
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );

  const stale = staleEntries(Array.getSomes(listing), {
    keep: [own, ...SHARED_FOLDERS],
    limit: SWEEP_LIMIT,
    maxAge: SWEEP_AGE,
    now: yield* Clock.currentTimeMillis,
  });

  yield* removeFolders(parent, stale);

  return stale.length;
});
