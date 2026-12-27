import { absentWhenMissing, absentWhenUnreadable, randomToken } from '@microeinhundert/effect-kit';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Clock, Duration, Effect, FileSystem, Function, Number, Option, Path, pipe, type PlatformError, Predicate, String } from 'effect';

import { FOLDER_MODE, placeOf, requireUsable, type SessionCall, trusted } from '#src/features/session/api/state-entry.ts';
import { CHECKED_MARKS } from '#src/features/session/api/worktree-marks.ts';
import { type ListedEntry, staleEntries, type StaleQuestion } from '#src/features/session/model/stale-entries.ts';

/**
 * How long nothing must have written a session's state before a sweep removes it.
 */
export const SWEEP_AGE = Duration.days(14);

/**
 * How many entries (sessions' state, gate runs) one sweep removes at most, so what starts with it stays short where
 * much has piled up; the next sweeps take the rest.
 */
export const SWEEP_LIMIT = 32;

/**
 * How many entries a sweep looks at at once.
 */
export const SWEEP_CONCURRENCY = 16;

/**
 * What ends the name of a folder a sweep set aside, before the time (epoch milliseconds) and the token of the sweep
 * that did. A session's folder is a state name (`stateName`), which holds no `.`, so no session's folder is ever taken
 * for one set aside.
 */
const ASIDE_MARK = '.swept-';

/**
 * The time a folder was set aside at, as its name tells it ({@link ASIDE_MARK}).
 */
const ASIDE_TIME = /\.swept-(?<time>[0-9]+)-/u;

/**
 * How long a folder set aside is left to the sweep that did. A sweep waits two seconds at most (`sweepWithinDeadline`)
 * and a removal under way ends with its hook's process, so a minute is a wide margin for both.
 */
const ASIDE_LEASE = Duration.minutes(1);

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
 * The name of the session a folder beside the session's own holds the state of: the folder's name, without what a
 * sweep added when it set the folder aside ({@link ASIDE_MARK}).
 */
const sessionOf = (name: string) => {
  return pipe(name, String.split(ASIDE_MARK), Array.headNonEmpty);
};

/**
 * What a sweep measures a folder by: how long nothing must have written it, and the moment the age is measured at.
 */
type Measure = Pick<StaleQuestion, 'maxAge' | 'now'>;

/**
 * Whether a folder's name says that another sweep set it aside so short a time ago that it may still be removing it
 * ({@link ASIDE_LEASE}). Node's removal takes entries that another process moved away for removed, so a sweep that took
 * such a folder over would leave both counting its session.
 */
const isBeingRemoved = (name: string, now: number) => {
  const time = pipe(ASIDE_TIME.exec(name)?.groups?.time, Option.fromNullishOr, Option.flatMap(Number.parse));

  return Option.exists(time, (setAsideAt) => {
    return now - setAsideAt < Duration.toMillis(ASIDE_LEASE);
  });
};

/**
 * Sets a folder aside for one sweep: renames it, beside itself, to its session's name with {@link ASIDE_MARK}, the
 * sweep's time and a token of its own (`randomToken`). The rename moves the folder whole or not at all, so of two
 * sweeps that take one folder at once one gets it, and a session that writes from then on writes a folder of its own.
 * The name it was set aside under; none where another sweep took the folder first.
 */
const setAside = Effect.fnUntraced(function* (parent: string, name: string, { now }: Measure) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const token = yield* randomToken;
  const aside = `${sessionOf(name)}${ASIDE_MARK}${now}-${token}`;
  const moved = yield* absentWhenMissing(fileSystem.rename(path.join(parent, name), path.join(parent, aside)));

  return Option.as(moved, aside);
});

/**
 * Whether a folder set aside is still stale by its times as they stand now ({@link listedFolder}): a session that
 * wrote it between the sweep's listing and the moment it was set aside has dated it anew.
 */
const isStillStale = Effect.fnUntraced(function* (parent: string, aside: string, measure: Measure) {
  const listed = yield* listedFolder(parent, aside);

  return Array.isReadonlyArrayNonEmpty(
    staleEntries(Option.toArray(listed), {
      ...measure,
      keep: [],
      limit: 1,
    }),
  );
});

/**
 * Logs that a stale folder was not removed, and why, at the debug level.
 */
const folderKept = (folder: string, problem: string) => {
  return Effect.logDebug('session_state_folder_kept').pipe(
    Effect.annotateLogs({
      folder,
      problem,
    }),
  );
};

/**
 * Whether an entry is a folder, read without following a symbolic link; a missing entry is not.
 */
const isFolder = Effect.fnUntraced(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenMissing(fileSystem.lstat(entry));

  return Option.exists(info, ({ type }) => {
    return type === 'Directory';
  });
});

/**
 * Moves a file to a place by renaming it where the file system refuses links, but not over an entry already there: the
 * session's own entry is kept. Unlike a link, the check and the rename leave a window in which an entry may appear and
 * be replaced, which only a file system that refuses links runs into.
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
 * file system refuses the link for another reason, the file is renamed there unless an entry is present.
 */
const putFileBack = Effect.fnUntraced(function* (from: string, to: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.link(from, to).pipe(
    Effect.catchReason('PlatformError', 'AlreadyExists', Function.constant(Effect.void)),
    Effect.catchTag('PlatformError', () => {
      return renameUnlessPresent(from, to);
    }),
  );
});

/**
 * Puts what a folder set aside holds back under its session's name, without ever replacing an entry the session has
 * made: a folder is made at the new place (never renamed over it) and what the old one held is moved into it entry by
 * entry, a folder that both hold merged the same way; a file is linked there, which fails where an entry of that name
 * exists, so the session's entry stays as it wrote it even where it appeared between the sweep's look and the move; a
 * file system that refuses links gets a rename that first looks for the entry ({@link renameUnlessPresent}). What
 * remains of the old one is removed.
 */
const putBack = Effect.fnUntraced(function* (from: string, to: string): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (yield* isFolder(from)) {
    yield* fileSystem
      .makeDirectory(to, {
        mode: FOLDER_MODE,
      })
      .pipe(Effect.catchReason('PlatformError', 'AlreadyExists', Function.constant(Effect.void)));
    const names = (yield* isFolder(to)) ? yield* fileSystem.readDirectory(from) : [];

    yield* Effect.forEach(
      names,
      (name) => {
        return putBack(path.join(from, name), path.join(to, name));
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  } else {
    yield* putFileBack(from, to);
  }

  yield* fileSystem.remove(from, {
    force: true,
    recursive: true,
  });
});

/**
 * Removes a folder set aside, with what it holds and never through a symbolic link, once it is dated again
 * ({@link isStillStale}); whether it removed it. One a session wrote meanwhile is put back under its session's name
 * with everything it held ({@link putBack}).
 */
const removeAside = Effect.fnUntraced(function* (parent: string, aside: string, measure: Measure) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(parent, aside);
  const isStale = yield* isStillStale(parent, aside, measure);

  if (!isStale) {
    yield* putBack(folder, path.join(parent, sessionOf(aside)));

    return false;
  }

  yield* fileSystem.remove(folder, {
    recursive: true,
  });

  return true;
});

/**
 * Removes one stale folder of a folder; whether it removed it. The folder is first set aside ({@link setAside}) and
 * then removed or put back ({@link removeAside}): one a session wrote meanwhile keeps everything it held, and one
 * another sweep took first is left to that sweep. Where the session has made a new folder by the time its old one is
 * put back, what the old one held is moved into the new one, which keeps what it holds. A folder that cannot be set
 * aside, put back or removed is kept, with a line in the debug log, and never fails the sweep.
 */
const removeStaleFolder = Effect.fnUntraced(
  function* (parent: string, name: string, measure: Measure) {
    const aside = yield* setAside(parent, name, measure);

    if (Option.isNone(aside)) {
      return false;
    }

    return yield* removeAside(parent, aside.value, measure);
  },
  (effect, parent, name) => {
    return effect.pipe(
      Effect.catch((error) => {
        return Effect.as(folderKept(`${parent}/${name}`, causeProblem(error)), false);
      }),
      Effect.catchDefect((defect) => {
        return Effect.as(folderKept(`${parent}/${name}`, causeProblem(defect)), false);
      }),
    );
  },
);

/**
 * The stale folders of a folder as a sweep takes them: the folders of the user's own ({@link listedFolder}) that
 * nothing wrote for the measure's age, without the session's own, the shared ones and those another sweep may still be
 * removing ({@link isBeingRemoved}), at most {@link SWEEP_LIMIT}.
 */
const staleFolders = Effect.fnUntraced(function* (parent: string, own: string, measure: Measure) {
  const fileSystem = yield* FileSystem.FileSystem;
  const entries = yield* fileSystem.readDirectory(parent);

  const names = Array.filter(entries, (name) => {
    return !isBeingRemoved(name, measure.now);
  });

  const listing = yield* Effect.forEach(
    names,
    (name) => {
      return listedFolder(parent, name);
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );

  return staleEntries(Array.getSomes(listing), {
    ...measure,
    keep: [own, ...SHARED_FOLDERS],
    limit: SWEEP_LIMIT,
  });
});

/**
 * Removes the state of the other sessions beside the call's that nothing wrote for {@link SWEEP_AGE}, at most
 * {@link SWEEP_LIMIT} of them, the one written longest ago first; how many it removed. It looks only at the folders
 * directly beside the session's own, in the kit's folder the session's state lives in, and only where that folder is
 * the kit's to use; it never removes the call's own session, the folders every session shares, a file, a symbolic
 * link or a folder of another user, and removing a folder never follows a link inside it. The folders are removed one
 * after the other ({@link removeStaleFolder}), so a sweep that is interrupted or killed leaves at most one folder
 * partly removed, set aside under a name no session reads, and a session that writes its state again while the sweep
 * runs keeps it; what the sweep cannot see is a session that only reads its state in that moment.
 */
export const sweepSessions = Effect.fnUntraced(function* (call: SessionCall) {
  const sessions = yield* sessionsFolder(call);

  if (Option.isNone(sessions)) {
    return 0;
  }

  const { own, parent } = sessions.value;
  const now = yield* Clock.currentTimeMillis;

  const measure: Measure = {
    maxAge: SWEEP_AGE,
    now,
  };

  const stale = yield* staleFolders(parent, own, measure);

  const removed = yield* Effect.forEach(
    stale,
    (name) => {
      return removeStaleFolder(parent, name, measure);
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(removed, Predicate.isTruthy).length;
});
