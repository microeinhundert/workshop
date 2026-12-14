import { Array, Clock, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { type GateStore, readHolder, removeEntry, runFilesIn } from '#src/features/gate/api/gate-store.ts';
import { RECORD_SUFFIX, type RunId, runIdOfRecord } from '#src/features/gate/model/gate-run-id.ts';
import { SWEEP_AGE, SWEEP_CONCURRENCY, SWEEP_LIMIT } from '#src/features/session/api/state-sweep.ts';
import { type ListedEntry, staleEntries, type StaleQuestion } from '#src/features/session/model/stale-entries.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';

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
 * A finished run as a sweep lists it by the given of its files: its id with the times they were last modified, read
 * without following a symbolic link. A file that is not there has no time; no times at all where one cannot be read,
 * which keeps the run.
 */
const listedRun = Effect.fnUntraced(function* (runId: RunId, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  const infos = yield* Effect.forEach(
    files,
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
 * The given runs as a sweep lists them, each by the files the given function names for it.
 */
const listedRuns = (runs: readonly RunId[], filesOfRun: (runId: RunId) => readonly string[]) => {
  return Effect.forEach(
    runs,
    (runId) => {
      return listedRun(runId, filesOfRun(runId));
    },
    {
      concurrency: SWEEP_CONCURRENCY,
    },
  );
};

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
 * The finished runs whose finish record nothing wrote for the question's age and no lock names: the only runs a sweep
 * looks at the other files of.
 */
const oldRuns = Effect.fnUntraced(function* (store: GateStore, question: Pick<StaleQuestion, 'keep' | 'maxAge' | 'now'>) {
  const path = yield* Path.Path;
  const finished = yield* finishedRuns(store);

  const records = yield* listedRuns(finished, (runId) => {
    return [runFilesIn(path, store.runs, runId).exit];
  });

  const oldRecords = staleEntries(records, {
    ...question,
    limit: finished.length,
  });

  return Array.filter(finished, (runId) => {
    return Array.contains(oldRecords, runId);
  });
});

/**
 * Removes the files of the finished runs nothing wrote for `SWEEP_AGE`, at most `SWEEP_LIMIT` runs, the one written
 * longest ago first; how many runs it removed. A run is finished once it has its finish record, which its runner
 * writes last, so a run that still goes on, or was killed before its record, is never removed, nor is a run a lock
 * still names. The sweep looks at the finish record of every finished run and at the other files only of a run whose
 * record is that old, so the runs of the last two weeks cost one look each. Only the four files of a run are removed,
 * each by its name, never through a symbolic link.
 */
export const sweepRuns = Effect.fn('sweepRuns')(function* (store: GateStore) {
  const path = yield* Path.Path;

  const question = {
    keep: yield* lockedRuns(store),
    maxAge: SWEEP_AGE,
    now: yield* Clock.currentTimeMillis,
  };

  const candidates = yield* oldRuns(store, question);

  const listing = yield* listedRuns(candidates, (runId) => {
    return filesOf(path, store, runId);
  });

  const stale = staleEntries(listing, {
    ...question,
    limit: SWEEP_LIMIT,
  });

  const staleRuns = Array.filter(candidates, (runId) => {
    return Array.contains(stale, runId);
  });

  yield* removeRuns(store, staleRuns);

  return staleRuns.length;
});
