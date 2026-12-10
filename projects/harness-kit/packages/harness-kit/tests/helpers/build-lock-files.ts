import { NodeServices } from '@effect/platform-node';
import { runProcess } from '@microeinhundert/effect-kit';
import { Clock, ConfigProvider, Duration, Effect, FileSystem, Layer, Number, Option, Path, Ref, String } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcess } from 'effect/process';

import { encodeOwner, GUARD_FOLDER, hostId, LOCK_FOLDER, type Owner, OWNER_FILE } from '#tooling/pack/build-lock-owner.ts';

/**
 * How long the shell that tells a process id may take to stop once interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * Where a record names a process id that means nothing here: another host, boot and process id namespace.
 */
const ANOTHER_HOST = 'another-host|another-boot|pid:[1]';

/**
 * How long the stand-in swap takes, so that a second builder arrives while the first one swaps.
 */
const SLOW_SWAP = Duration.millis(300);

/**
 * The services the suites of the build lock run on: a live clock is the caller's to ask for (`excludeTestServices`),
 * since the runners wait for one another on it; the environment is empty, so that the shell's does not matter.
 */
export const buildLockServices = Layer.mergeAll(
  NodeServices.layer,
  Digest.layerWebCrypto,
  ConfigProvider.layer(
    ConfigProvider.fromEnv({
      env: {},
    }),
  ),
);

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
 * Lays a folder of the build lock (the lock or its guard) down with the given owner record. Gives the folder's path.
 */
const layFolder = Effect.fn('layFolder')(function* (root: string, name: string, owner: typeof Owner.Type) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, name);
  const record = yield* Effect.orDie(encodeOwner(owner));

  yield* fileSystem.makeDirectory(folder);
  yield* fileSystem.writeFileString(path.join(folder, OWNER_FILE), record);

  return folder;
});

/**
 * Lays a lock folder down as another run of this host left it: its owner record names the given process id and token.
 * Gives the lock's path.
 */
export const heldLock = Effect.fn('heldLock')(function* (root: string, pid: number, token: string) {
  const host = yield* hostId();

  return yield* layFolder(root, LOCK_FOLDER, {
    host,
    pid,
    token,
  });
});

/**
 * Lays the take-over guard down as a run of this host holds it: its owner record names the given process id and token.
 * Gives the guard's path.
 */
export const heldGuard = Effect.fn('heldGuard')(function* (root: string, pid: number, token: string) {
  const host = yield* hostId();

  return yield* layFolder(root, GUARD_FOLDER, {
    host,
    pid,
    token,
  });
});

/**
 * Lays the take-over guard down as a run of another host holds it. Gives the guard's path.
 */
export const foreignGuard = Effect.fn('foreignGuard')(function* (root: string, pid: number, token: string) {
  return yield* layFolder(root, GUARD_FOLDER, {
    host: ANOTHER_HOST,
    pid,
    token,
  });
});

/**
 * Lays a lock folder down as a run of another host left it. Gives the lock's path.
 */
export const foreignLock = Effect.fn('foreignLock')(function* (root: string, pid: number, token: string) {
  return yield* layFolder(root, LOCK_FOLDER, {
    host: ANOTHER_HOST,
    pid,
    token,
  });
});

/**
 * Sets the folder's time of writing back by the given age, as if it had stood so long.
 */
export const ageFolder = Effect.fn('ageFolder')(function* (folder: string, age: Duration.Duration) {
  const fileSystem = yield* FileSystem.FileSystem;
  const now = yield* Clock.currentTimeMillis;
  const written = (now - Duration.toMillis(age)) / 1000;

  yield* fileSystem.utimes(folder, written, written);
});

/**
 * A swap of `dist/` that tells how many swaps ran at once, at most.
 */
export const countingSwap = Effect.fn('countingSwap')(function* () {
  const running = yield* Ref.make(0);
  const most = yield* Ref.make(0);

  /**
   * The swap: counts the swaps that run at once.
   */
  const swap = Effect.gen(function* () {
    const now = yield* Ref.updateAndGet(running, Number.increment);

    yield* Ref.update(most, (seen) => {
      return Number.max(seen, now);
    });
    yield* Effect.sleep(SLOW_SWAP);
    yield* Ref.update(running, Number.decrement);
  });

  return {
    most,
    swap,
  };
});
