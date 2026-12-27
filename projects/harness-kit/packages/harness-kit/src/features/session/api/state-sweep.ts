import { absentWhenMissing, absentWhenUnreadable, randomToken } from '@microeinhundert/effect-kit';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Clock, Duration, Effect, FileSystem, Function, Option, Path, pipe, Predicate } from 'effect';

import { placeOf, requireUsable, type SessionCall, trusted } from '#src/features/session/api/state-entry.ts';
import { putBack } from '#src/features/session/api/state-put-back.ts';
import { CHECKED_MARKS } from '#src/features/session/api/worktree-marks.ts';
import { isTaken, readSetAsideName, type SetAside, type SetAsideName, setAsideName } from '#src/features/session/model/set-aside-name.ts';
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
 * What a sweep measures a folder by: how long nothing must have written it, and the moment the age is measured at.
 */
type Measure = Pick<StaleQuestion, 'maxAge' | 'now'>;

/**
 * A folder a sweep took: its name as it stands, with what that name says.
 */
interface TakenFolder extends SetAsideName {
  readonly name: string;
}

/**
 * Takes a folder for a step of one sweep: renames it, beside itself, to the name of its session at that step, with the
 * sweep's time and a token of its own (`setAsideName`). The rename moves the folder whole or not at all, so of two
 * sweeps that take one folder at once one gets it, and a session that writes from then on writes a folder of its own.
 * The folder's new name; none where another sweep took it first.
 */
const takeFolder = Effect.fnUntraced(function* (parent: string, name: string, taking: Omit<SetAside, 'token'>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const taken = setAsideName({
    ...taking,
    token: yield* randomToken,
  });

  const moved = yield* absentWhenMissing(fileSystem.rename(path.join(parent, name), path.join(parent, taken)));

  return Option.as(moved, taken);
});

/**
 * Whether a folder is stale by its times as they stand now ({@link listedFolder}): a session that wrote it since the
 * sweep's listing has dated it anew.
 */
const isStale = Effect.fnUntraced(function* (parent: string, name: string, measure: Measure) {
  const listed = yield* listedFolder(parent, name);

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
 * Removes a folder with what it holds, never through a symbolic link; whether it removed it. The folder first takes
 * the name of one being removed ({@link takeFolder}), so that a later sweep finishes a removal that was stopped and
 * never puts its rest back. Only a folder of that name is removed with what it holds.
 */
const removeFolder = Effect.fnUntraced(function* (parent: string, folder: TakenFolder, now: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const removing = yield* takeFolder(parent, folder.name, {
    now,
    session: folder.session,
    step: 'removing',
  });

  if (Option.isNone(removing)) {
    return false;
  }

  yield* fileSystem.remove(path.join(parent, removing.value), {
    recursive: true,
  });

  return true;
});

/**
 * Brings a folder a sweep took to its end, whether this sweep took it or an earlier one that was stopped; whether it
 * removed it. One being removed is removed, and so is one that was stale when it was set aside ({@link isStale}); any
 * other is put back under its session's name with everything it holds (`putBack`).
 *
 * The age of a folder set aside is measured at the time its name tells, never at a later one: no session writes a
 * folder set aside, and moving entries out of it only dates it later, so every sweep that asks gets the same answer,
 * however long after. One without a time in its name, which only an older kit set aside, is measured at the sweep's
 * own.
 */
const settleFolder = Effect.fnUntraced(function* (parent: string, folder: TakenFolder, measure: Measure) {
  const path = yield* Path.Path;

  const isRemovable =
    folder.isRemoving ||
    (yield* isStale(parent, folder.name, {
      ...measure,
      now: Option.getOrElse(folder.time, Function.constant(measure.now)),
    }));

  if (isRemovable) {
    return yield* removeFolder(parent, folder, measure.now);
  }

  yield* putBack(path.join(parent, folder.name), path.join(parent, folder.session));

  return false;
});

/**
 * The folder a sweep settles for a name of its listing: one an earlier sweep left as it is, and a session's folder once
 * it is set aside ({@link takeFolder}). None where the session has written it since the listing, so that it stays in
 * its place, or where another sweep took it first.
 */
const folderToSettle = Effect.fnUntraced(function* (parent: string, name: string, measure: Measure) {
  const left = readSetAsideName(name);

  if (Option.isSome(left)) {
    return Option.some<TakenFolder>({
      ...left.value,
      name,
    });
  }

  if (!(yield* isStale(parent, name, measure))) {
    return Option.none<TakenFolder>();
  }

  const aside = yield* takeFolder(parent, name, {
    now: measure.now,
    session: name,
    step: 'swept',
  });

  return Option.map(aside, (taken): TakenFolder => {
    return {
      isRemoving: false,
      name: taken,
      session: name,
      time: Option.some(measure.now),
    };
  });
});

/**
 * Sweeps one folder of a folder; whether it removed it. A folder this sweep takes, or an earlier one left
 * ({@link folderToSettle}), is removed or put back ({@link settleFolder}): one a session wrote meanwhile keeps
 * everything it held, and one another sweep took first is left to that sweep. Where the session has made a new folder
 * by the time its old one is put back, what the old one held is moved into the new one, which keeps what it holds. A
 * folder that cannot be set aside, put back or removed is kept, with a line in the debug log, and never fails the
 * sweep.
 */
const sweepFolder = Effect.fnUntraced(
  function* (parent: string, name: string, measure: Measure) {
    const folder = yield* folderToSettle(parent, name, measure);

    if (Option.isNone(folder)) {
      return false;
    }

    return yield* settleFolder(parent, folder.value, measure);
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
 * The folders of the user's own that an earlier sweep took and left, whatever their age, among the names of a folder's
 * entries; those another sweep may still be at work on are not (`isTaken`).
 */
const leftFolders = (parent: string, names: readonly string[], now: number) => {
  const left = Array.filter(names, (name) => {
    return Option.exists(readSetAsideName(name), (aside) => {
      return !isTaken(aside, now);
    });
  });

  return Effect.filter(
    left,
    Effect.fnUntraced(function* (name) {
      const path = yield* Path.Path;

      return yield* isOwnFolder(path.join(parent, name));
    }),
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );
};

/**
 * The folders of a folder a sweep goes through, at most {@link SWEEP_LIMIT}: first those an earlier sweep left
 * ({@link leftFolders}), then the sessions' folders of the user's own ({@link listedFolder}) that nothing wrote for the
 * measure's age, without the session's own and the shared ones.
 */
const foldersToSweep = Effect.fnUntraced(function* (parent: string, own: string, measure: Measure) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(parent);
  const left = yield* leftFolders(parent, names, measure.now);

  const listing = yield* Effect.forEach(
    Array.filter(names, (name) => {
      return Option.isNone(readSetAsideName(name));
    }),
    (name) => {
      return listedFolder(parent, name);
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );

  const stale = staleEntries(Array.getSomes(listing), {
    ...measure,
    keep: [own, ...SHARED_FOLDERS],
    limit: SWEEP_LIMIT,
  });

  return pipe(left, Array.appendAll(stale), Array.take(SWEEP_LIMIT));
});

/**
 * Removes the state of the other sessions beside the call's that nothing wrote for {@link SWEEP_AGE}, and first brings
 * to its end what an earlier sweep left; at most {@link SWEEP_LIMIT} folders, of the sessions' own the one written
 * longest ago first; how many it removed. It looks only at the folders directly beside the session's own, in the kit's
 * folder the session's state lives in, and only where that folder is the kit's to use; it never removes the call's own
 * session, the folders every session shares, a file, a symbolic link or a folder of another user, and removing a folder
 * never follows a link inside it. The folders are swept one after the other ({@link sweepFolder}), so a sweep that is
 * interrupted or killed leaves at most one folder partly removed or partly put back, under a name no session reads and
 * which a later sweep goes on from, and a session that writes its state again while the sweep runs keeps it; what the
 * sweep cannot see is a session that only reads its state in that moment.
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

  const folders = yield* foldersToSweep(parent, own, measure);

  const removed = yield* Effect.forEach(
    folders,
    (name) => {
      return sweepFolder(parent, name, measure);
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(removed, Predicate.isTruthy).length;
});
