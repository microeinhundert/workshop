import { Array, Config, DateTime, Duration, Effect, FileSystem, Number, Option, Path, pipe, Schema, String } from 'effect';
import { Digest } from 'effect/crypto';

import { GateFailed } from '#src/features/gate/model/gate-failures.ts';
import { RECORD_SUFFIX, type RunId, RunIdSchema } from '#src/features/gate/model/gate-run-id.ts';
import { FOLDER_MODE, temporaryStateRoot, trusted } from '#src/features/session/api/state-entry.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * Where the gate runs keep their files: `runs/`, a run's files by its id, and `locks/`, one lock per repository root.
 */
export interface GateStore {
  readonly locks: string;
  readonly runs: string;
}

/**
 * The files of one run: its runner's process id (`.pid`, written first), its command's process group id (`.group`,
 * written by the command's shell before the command runs), its command's output (`.log`) and its finish record
 * (`.exit`, written last).
 */
export interface RunFiles {
  readonly exit: string;
  readonly group: string;
  readonly log: string;
  readonly pid: string;
}

/**
 * The gates' folder in the kit's own folder of the temporary folder.
 */
const GATES_FOLDER = 'gates';

/**
 * How many hexadecimal digits of the SHA-256 digest of a repository root name its lock.
 */
const LOCK_HASH_LENGTH = 16;

/**
 * The folder `HARNESS_KIT_GATE_DIR` names, if any.
 */
const configuredFolder = sessionVariable('HARNESS_KIT_GATE_DIR');

/**
 * The folders the store lives below, from the topmost the kit makes down to the store's own: `HARNESS_KIT_GATE_DIR`,
 * else `gates/` of the kit's folder in the temporary folder (`$TMPDIR/harness-kit-<uid>/gates`).
 */
const baseFolders = Effect.gen(function* () {
  const path = yield* Path.Path;
  const configured = yield* configuredFolder;

  return yield* Option.match(configured, {
    onNone: () => {
      return Effect.map(temporaryStateRoot, (kit) => {
        return Array.make(kit, path.join(kit, GATES_FOLDER));
      });
    },
    onSome: (folder) => {
      return Effect.succeed(Array.make(path.resolve(folder)));
    },
  });
});

/**
 * Creates a folder of the store if it is missing, owner-only, and checks it: a folder that is a symbolic link or owned
 * by another user fails with `StateEntryRefused`.
 */
const makeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.makeDirectory(folder, {
    mode: FOLDER_MODE,
    recursive: true,
  });

  yield* trusted(folder, 'Directory');
});

/**
 * The gate store, its folders created owner-only and checked, each before the next.
 */
export const openStore = Effect.fn('openStore')(function* () {
  const path = yield* Path.Path;
  const folders = yield* baseFolders;
  const base = Array.lastNonEmpty(folders);

  const store: GateStore = {
    locks: path.join(base, 'locks'),
    runs: path.join(base, 'runs'),
  };

  yield* Effect.forEach([...folders, store.runs, store.locks], makeFolder, {
    concurrency: 1,
    discard: true,
  });

  return store;
});

/**
 * The files of a run in the folder its files live in.
 */
export const runFilesIn = (path: Path.Path, runs: string, runId: RunId): RunFiles => {
  const base = path.join(runs, runId);

  return {
    exit: String.concat(base, RECORD_SUFFIX),
    group: `${base}.group`,
    log: `${base}.log`,
    pid: `${base}.pid`,
  };
};

/**
 * The lock of a repository root: `locks/` and the first digits of the SHA-256 digest of the root.
 */
export const lockOf = Effect.fn('lockOf')(function* (store: GateStore, root: string) {
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(root));

  return path.join(store.locks, pipe(hex, String.slice(0, LOCK_HASH_LENGTH)));
});

/**
 * Writes a run's file atomically: a temporary file beside it, renamed over it, so a reader sees the whole text or none.
 */
export const writeAtomically = Effect.fn('writeAtomically')(function* (file: string, text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const temporary = `${file}.tmp`;

  yield* fileSystem.writeFileString(temporary, text);
  yield* fileSystem.rename(temporary, file);
});

/**
 * The text of a run's file; none when it is not (yet) written.
 */
export const readText = Effect.fn('readText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readFileString(file).pipe(
    Effect.asSome,
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
  );
});

/**
 * Takes a lock for a run: creates the symbolic link that names it, which fails while the link exists, so of two runs that
 * try at once one gets it. True when the run holds the lock.
 */
export const tryLock = Effect.fn('tryLock')(function* (lock: string, runId: RunId) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.symlink(runId, lock).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'AlreadyExists', () => {
      return Effect.succeed(false);
    }),
  );
});

/**
 * Reads the run id a lock names.
 */
const decodeRunId = Schema.decodeOption(RunIdSchema);

/**
 * What a lock's entry holds: none when it is gone; else the run it names, none inside when it cannot be read (an entry
 * that is no link, or a link that names no run). Any failure to read it other than its absence reads as unreadable.
 */
export const readLock = Effect.fn('readLock')(function* (lock: string): Effect.fn.Return<Option.Option<Option.Option<RunId>>, never, FileSystem.FileSystem> {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readLink(lock).pipe(
    Effect.map((target) => {
      return Option.some(decodeRunId(target));
    }),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeedNone;
    }),
    Effect.catchTag('PlatformError', () => {
      return Effect.succeedSome(Option.none());
    }),
  );
});

/**
 * The run a lock names; none when no run holds it or the lock cannot be read.
 */
export const readHolder = Effect.fn('readHolder')(function* (lock: string) {
  const entry = yield* readLock(lock);

  return Option.flatten(entry);
});

/**
 * Removes a lock, a mutex (a folder) or a file, never following a symbolic link; one that is gone already is no
 * failure.
 */
export const removeEntry = Effect.fn('removeEntry')(function* (entry: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .remove(entry, {
      recursive: true,
    })
    .pipe(
      Effect.catchReason('PlatformError', 'NotFound', () => {
        return Effect.void;
      }),
    );
});

/**
 * Takes the mutex that clears a stale lock: creates its folder, which fails while it exists. True when taken.
 */
export const takeMutex = Effect.fn('takeMutex')(function* (mutex: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem
    .makeDirectory(mutex, {
      mode: FOLDER_MODE,
    })
    .pipe(
      Effect.as(true),
      Effect.catchReason('PlatformError', 'AlreadyExists', () => {
        return Effect.succeed(false);
      }),
    );
});

/**
 * How long ago an entry of the store (a clearing mutex, a lock) was made, by its modification time; none when it is gone
 * or cannot be read.
 */
export const entryAge = Effect.fn('entryAge')(function* (mutex: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* DateTime.now;

  const info = yield* absentWhenUnreadable(fileSystem.stat(mutex));

  return pipe(
    info,
    Option.flatMap((found) => {
      return found.mtime;
    }),
    Option.map((taken) => {
      return Duration.millis(Number.max(0, DateTime.toEpochMillis(now) - taken.getTime()));
    }),
  );
});

/**
 * How long a waiting run and `gate await` sleep between looks when `HARNESS_KIT_GATE_POLL_MILLIS` sets nothing.
 */
const DEFAULT_POLL = Duration.seconds(5);

/**
 * The variable that sets how often waiting runs and awaits look.
 */
const POLL_VARIABLE = 'HARNESS_KIT_GATE_POLL_MILLIS';

/**
 * How long a waiting run and `gate await` sleep between looks: `HARNESS_KIT_GATE_POLL_MILLIS`, a whole number of
 * milliseconds above 0, else 5 seconds. Any other value fails with `GateFailed` naming it, so a typo neither slows every
 * wait to the default nor makes a wait spin.
 */
export const pollInterval = Config.schema(Schema.Int.check(Schema.isGreaterThan(0)), POLL_VARIABLE).pipe(
  Config.map(Duration.millis),
  Config.withDefault(DEFAULT_POLL),
  Effect.mapError((error) => {
    return GateFailed.make({
      message: `harness-kit gate: ${POLL_VARIABLE} must be a whole number of milliseconds above 0: ${error.message}`,
    });
  }),
);
