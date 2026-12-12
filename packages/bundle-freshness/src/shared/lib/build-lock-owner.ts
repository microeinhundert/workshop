import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { Array, Context, Effect, FileSystem, Function, Option, Path, type PlatformError, Predicate, Random, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * A process id: a positive safe integer, the one form the lock writes and reads (its owner record, `sh`'s output). 0
 * and the negative ids name no process; for `kill` they name a group.
 */
const PidSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * Reads a process id from the text `sh` printed; none for any other text.
 */
const decodePid = Schema.decodeOption(Schema.FiniteFromString.pipe(Schema.decodeTo(PidSchema)));

/**
 * The name `sh` gives the scripts of the lock as `$0`.
 */
const SCRIPT_NAME = 'bundle-freshness-lock';

/**
 * Prints the process id of the process that started the script: the process the lock belongs to.
 */
const PARENT_SCRIPT = 'echo "$PPID"';

/**
 * Defines `signalable TARGET`, which succeeds where a signal 0 reaches the process, or is refused for want of
 * permission: a process of another user, or of another user's namespace, lives. Only a process that is not there
 * (ESRCH) fails. The refusal is read in the C locale.
 */
const SIGNALABLE_FUNCTION = unindent`
  signalable() {
    answer=$(export LC_ALL=C; kill -s 0 -- "$1" 2>&1) && return 0
    case "$answer" in *ermitted*) return 0 ;; esac
    return 1
  }
`;

/**
 * The process id of this run, from the shell that started it.
 */
const runnerPid = Effect.fn('runnerPid')(function* () {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', PARENT_SCRIPT, SCRIPT_NAME], {
      detached: false,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `the build lock could not run sh: ${error.message}`,
      });
    }),
  );

  return yield* Effect.fromOption(decodePid(String.trim(run.stdout)), () => {
    return PackFailed.make({
      message: `the build lock could not read its own process id from sh: ${String.trim(run.stdout)}`,
    });
  });
});

/**
 * The folder, beside `dist/`, whose existence says that a run is building. It is created atomically: its owner record
 * is written into a folder of its own, which is renamed to this name, and a rename onto a folder with files in it
 * fails, so the lock is never seen without its record and never replaces another.
 */
export const LOCK_FOLDER = 'dist.lock';

/**
 * The folder, beside the lock, that a run holds while it removes or rewrites the lock: one run at a time looks at the
 * lock to judge it and moves it, so the lock it judged is the lock it moves.
 */
export const GUARD_FOLDER = 'dist.lock.takeover';

/**
 * The file in the lock folder that names the run holding it.
 */
export const OWNER_FILE = 'owner.json';

/**
 * The variable a build that a locked run starts inherits: the token of the run holding the lock, so that the build
 * (the build of the package) does not wait on a lock its own parent holds.
 */
export const LOCK_TOKEN_VARIABLE = 'BUNDLE_FRESHNESS_BUILD_LOCK_TOKEN';

/**
 * Who holds a lock: the process id of the process that builds (so a lock of a killed run is known at once), the host
 * that process runs on (so a process id is judged only where it means something) and a token that is the run's alone
 * (so a lock of another run is never taken for one's own, whatever the process ids).
 */
export const Owner = Schema.Struct({
  host: Schema.String,
  pid: PidSchema,
  token: Schema.String,
});

/**
 * The token of the lock the running build is under, for the build it starts to inherit ({@link LOCK_TOKEN_VARIABLE});
 * none outside `ensureBuilt`.
 */
export const HeldLockToken = Context.Reference<Option.Option<string>>('@microeinhundert/bundle-freshness/build-lock-owner/HeldLockToken', {
  defaultValue: Option.none,
});

/**
 * Checks that the lock the running build holds is still its own, failing where it is not: the build runs it just before
 * it swaps `dist/`, so that a build whose lock was lost swaps nothing. It succeeds where no lock is held.
 */
export const HeldLockCheck = Context.Reference<Effect.Effect<void, PackFailed | PlatformError.PlatformError>>('@microeinhundert/bundle-freshness/build-lock-owner/HeldLockCheck', {
  defaultValue: Function.constant(Effect.void),
});

/**
 * Reads an owner record from its text.
 */
export const decodeOwner = Schema.decodeEffect(Schema.fromJsonString(Owner));

/**
 * Writes an owner record as text.
 */
export const encodeOwner = Schema.encodeEffect(Schema.fromJsonString(Owner));

/**
 * A token no other run has: random digits and letters.
 */
export const newToken = Effect.fn('newToken')(function* () {
  const high = yield* Random.nextInt;
  const low = yield* Random.nextInt;

  return String.concat(Math.abs(high).toString(36), Math.abs(low).toString(36));
});

/**
 * The process id of this run, from the shell that started it.
 */
export const ownPid = Effect.fn('ownPid')(function* () {
  return yield* runnerPid();
});

/**
 * Whether the failure of a rename or a create is that the lock is there already: the reason of a rename onto a folder
 * with files in it, or of a create where the name is taken.
 */
export const isTaken = (error: PlatformError.PlatformError) => {
  return Predicate.isTagged(error.reason, 'AlreadyExists') || Predicate.isTagged(error.reason, 'DirectoryNotEmpty');
};

/**
 * Writes the owner record into the folder.
 */
export const writeOwner = Effect.fn('writeOwner')(function* (folder: string, owner: typeof Owner.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeOwner(owner));

  yield* fileSystem.writeFileString(path.join(folder, OWNER_FILE), text);
});

/**
 * Replaces the owner record of a lock by another, atomically: the new record is written beside the old and renamed over
 * it, so a reader sees one or the other, whole.
 */
export const rewriteOwner = Effect.fn('rewriteOwner')(function* (lock: string, owner: typeof Owner.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeOwner(owner));
  const next = path.join(lock, String.concat(OWNER_FILE, '.next'));

  yield* fileSystem.writeFileString(next, text);
  yield* fileSystem.rename(next, path.join(lock, OWNER_FILE));
});

/**
 * Who holds the lock; none where the folder is gone or holds no record that can be read. Any other failure to read the
 * record fails.
 */
export const readOwner = Effect.fn('readOwner')(function* (lock: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const text = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  if (Option.isNone(text)) {
    return Option.none();
  }

  return yield* Effect.option(decodeOwner(text.value));
});

/**
 * The text of a file of the kernel's `/proc`; empty where the system has none.
 */
const readKernelFile = Effect.fn('readKernelFile')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readFileString(file).pipe(
    Effect.map(String.trim),
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );
});

/**
 * Where the kernel names the process id namespace this process is in.
 */
const NAMESPACE_LINK = '/proc/self/ns/pid';

/**
 * Names where process ids mean something: the machine's name, its boot and the process id namespace this process runs
 * in (a container has its own), so that an owner record of another host, boot or namespace is not judged by asking
 * whether its process id lives. A part a system does not give is empty.
 */
export const hostId = Effect.fn('hostId')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const name = yield* readKernelFile('/proc/sys/kernel/hostname');
  const boot = yield* readKernelFile('/proc/sys/kernel/random/boot_id');

  const namespace = yield* fileSystem.readLink(NAMESPACE_LINK).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed('');
    }),
  );

  return Array.join([name, boot, namespace], '|');
});

/**
 * Exits 0 while the process of its first argument lives: a signal 0 reaches it, or is refused for want of permission (a
 * process of another user lives), or its `/proc` entry exists. The refusal is read in the C locale.
 */
export const LIVENESS_SCRIPT = unindent`
  ${SIGNALABLE_FUNCTION}
  signalable "$1" && exit 0
  [ -d "/proc/$1" ] && exit 0
  exit 1
`;

/**
 * Whether the process with the given id lives, where a lock is concerned: a process of another user counts as alive
 * (the gate's probe, `isAlive`, counts it so too), and a shell that cannot be asked counts as alive, so that no lock is
 * taken over on a guess.
 */
export const isProcessLive = Effect.fn('isProcessLive')(function* (pid: number) {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', LIVENESS_SCRIPT, SCRIPT_NAME, `${pid}`], {
      detached: false,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(Effect.orElseSucceed(Function.constant(undefined)));

  return Predicate.isUndefined(run) || run.exitCode === 0;
});
