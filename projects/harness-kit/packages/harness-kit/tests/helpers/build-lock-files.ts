import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, FileSystem, Number, Option, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { encodeOwner, LOCK_FOLDER, OWNER_FILE } from '#tooling/pack/build-lock-owner.ts';

/**
 * How long the shell that tells a process id may take to stop once interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The id of a process that has ended: the shell of a command that prints its own id and exits.
 */
export const deadPid = Effect.gen(function* () {
  const run = yield* runProcess(
    ChildProcess.make('sh', ['-c', 'echo $$'], {
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return Number.parse(String.trim(run.stdout)).pipe(Option.getOrThrow);
});

/**
 * Lays a lock folder down as another run left it: its owner record names the given process id and token. Gives the
 * lock's path.
 */
export const heldLock = Effect.fn('heldLock')(function* (root: string, pid: number, token: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const lock = path.join(root, LOCK_FOLDER);

  const record = yield* Effect.orDie(
    encodeOwner({
      pid,
      token,
    }),
  );

  yield* fileSystem.makeDirectory(lock);
  yield* fileSystem.writeFileString(path.join(lock, OWNER_FILE), record);

  return lock;
});
