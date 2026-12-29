import { DigitsNumberSchema, PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Predicate, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * A process id: a positive safe integer, the one form the lock writes and reads (its owner record, `sh`'s output). 0
 * and the negative ids name no process; for `kill` they name a group.
 */
export const PidSchema = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * Reads a process id from the digits `sh` printed; none for any other text.
 */
const decodePid = Schema.decodeOption(DigitsNumberSchema.pipe(Schema.decodeTo(PidSchema)));

/**
 * The name `sh` gives the scripts of the lock as `$0`.
 */
const SCRIPT_NAME = 'bundle-freshness-lock';

/**
 * Prints the process id of the process that started the script: the process the lock belongs to.
 */
const PARENT_SCRIPT = 'echo "$PPID"';

/**
 * Defines `signalable TARGET`, which succeeds where a signal 0 reaches the process, or is
 * refused for want of permission: a process of another user, or of another user's namespace,
 * lives. Only a process that is not there (ESRCH) fails. The refusal is read in the C locale.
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
export const ownPid = Effect.fn('ownPid')(function* () {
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
 * Whether the process with the given id lives, where a lock is concerned: a process of
 * another user counts as alive (the gate's probe, `isAlive`, counts it so too), and a
 * shell that cannot be asked counts as alive, so that no lock is taken over on a guess.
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
