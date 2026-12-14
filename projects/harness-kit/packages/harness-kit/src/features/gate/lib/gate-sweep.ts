import { Array, Clock, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { type GateStore, readHolder, removeEntry, runFilesIn } from '#src/features/gate/api/gate-store.ts';
import { RECORD_SUFFIX, type RunId, runIdOfRecord } from '#src/features/gate/model/gate-run-id.ts';
import { SWEEP_AGE } from '#src/features/session/api/state-sweep.ts';
import { type ListedEntry, staleEntries } from '#src/features/session/model/stale-entries.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * How many runs one sweep removes at most, so a run starts at once where much has piled up; the next runs take the
 * rest.
 */
const SWEEP_LIMIT = 32;

/**
 * How many entries a sweep looks at or removes at once.
 */
const SWEEP_CONCURRENCY = 16;

/**
 * The runs the locks of the store name, which may still be looked at by a run that waits for one of them.
 */
const lockedRuns = Effect.fnUntraced(function* (store: GateStore) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(store.locks);

  const holders = yield* Effect.forEach(
    names,
    (name) => {
      return readHolder(path.join(store.locks, name));
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );

  return Array.getSomes(holders);
});

/**
 * The files of a run, whichever of them exist.
 */
const filesOf = (path: Path.Path, store: GateStore, runId: RunId) => {
  const files = runFilesIn(path, store.runs, runId);

  return [files.pid, files.group, files.log, files.exit];
};

/**
 * A finished run as a sweep lists it: its id with the times its files were last modified, read without following a
 * symbolic link. A file that is not there has no time; no times at all where one cannot be read, which keeps the run.
 */
const listedRun = Effect.fnUntraced(function* (store: GateStore, runId: RunId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const infos = yield* Effect.forEach(
    filesOf(path, store, runId),
    (file) => {
      return absentWhenUnreadable(fileSystem.lstat(file));
    },
    {
      concurrency: 'unbounded',
    },
  );

  const times = Array.map(Array.getSomes(infos), (info) => {
    return Option.map(info.mtime, (time) => {
      return time.getTime();
    });
  });

  const listed: ListedEntry = {
    modified: Array.every(times, Option.isSome) ? Array.getSomes(times) : [],
    name: runId,
  };

  return listed;
});

/**
 * The runs of the store that have their finish record.
 */
const finishedRuns = Effect.fnUntraced(function* (store: GateStore) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(store.runs);

  return Array.flatMap(names, (name) => {
    if (!pipe(name, String.endsWith(RECORD_SUFFIX))) {
      return Array.empty<RunId>();
    }

    return Option.toArray(runIdOfRecord(name));
  });
});

/**
 * Removes the files of the given runs, each by its name, never through a symbolic link.
 */
const removeRuns = Effect.fnUntraced(function* (store: GateStore, runs: readonly RunId[]) {
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Array.flatMap(runs, (runId) => {
      return filesOf(path, store, runId);
    }),
    removeEntry,
    {
      concurrency: SWEEP_CONCURRENCY,
      discard: true,
    },
  );
});

/**
 * Removes the files of the finished runs nothing wrote for `SWEEP_AGE`, at most {@link SWEEP_LIMIT} runs, the one
 * written longest ago first; how many runs it removed. A run is finished once it has its finish record, which its
 * runner writes last, so a run that still goes on, or was killed before its record, is never removed, nor is a run a
 * lock still names. Only the four files of a run are removed, each by its name, never through a symbolic link.
 */
export const sweepRuns = Effect.fn('sweepRuns')(function* (store: GateStore) {
  const finished = yield* finishedRuns(store);

  const listing = yield* Effect.forEach(
    finished,
    (runId) => {
      return listedRun(store, runId);
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );

  const stale = staleEntries(listing, {
    keep: yield* lockedRuns(store),
    limit: SWEEP_LIMIT,
    maxAge: SWEEP_AGE,
    now: yield* Clock.currentTimeMillis,
  });

  const staleRuns = Array.filter(finished, (runId) => {
    return Array.contains(stale, runId);
  });

  yield* removeRuns(store, staleRuns);

  return staleRuns.length;
});
