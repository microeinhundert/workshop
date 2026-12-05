import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { ageFolder, buildLockServices, deadPid, foreignLock, heldLock } from '#tests/helpers/build-lock-files.ts';
import { GUARD_STALE_AGE } from '#tooling/pack/build-lock-guard.ts';
import { GUARD_FOLDER, isProcessLive, LIVENESS_SCRIPT, LOCK_FOLDER, OWNER_FILE, ownPid, readOwner } from '#tooling/pack/build-lock-owner.ts';
import { buildLock, STALE_LOCK_AGE } from '#tooling/pack/build-lock.ts';

/**
 * How long a run is given to take a lock it should not take.
 */
const NOT_TAKEN = Duration.millis(500);

/**
 * How long a run is given to take a lock it should take over.
 */
const TAKEN = Duration.seconds(5);

/**
 * How much older than the limit a lock is made to be.
 */
const BEYOND = Duration.minutes(1);

/**
 * Runs the liveness probe as the user `nobody`, a user other than the one this test runs as; none where the machine has
 * no `setpriv` or the test may not become another user.
 */
const probeAsNobody = Effect.fn('probeAsNobody')(function* (script: string, ...args: readonly string[]) {
  const run = yield* runProcess(
    ChildProcess.make('setpriv', ['--reuid=65534', '--regid=65534', '--clear-groups', 'sh', '-c', script, 'probe', ...args], {
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  ).pipe(Effect.option);

  return Option.filter(run, ({ exitCode }) => {
    return exitCode === 0;
  });
});

// A live clock, since the runners wait for one another on it.
layer(buildLockServices, {
  excludeTestServices: true,
})('The build lock judges a lock', (it) => {
  it.effect('by its owner process while that lives, however old the lock is', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const live = yield* ownPid();
      const lock = yield* heldLock(root, live, 'a-long-build');

      yield* ageFolder(lock, Duration.sum(STALE_LOCK_AGE, BEYOND));

      const outcome = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));
      const held = yield* readOwner(lock);

      assert.isTrue(Option.isNone(outcome));
      assert.isTrue(
        Option.exists(held, ({ token }) => {
          return token === 'a-long-build';
        }),
      );
    });
  });

  it.effect('by its age alone where its record is of another host, whatever its process id', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const lock = yield* foreignLock(root, gone, 'another-hosts-run');

      // Young: its process id means nothing here, so it is not taken over although no such process lives.
      const young = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));

      assert.isTrue(Option.isNone(young));

      yield* ageFolder(lock, Duration.sum(STALE_LOCK_AGE, BEYOND));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('by its age alone where it has no record that can be read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const lock = path.join(root, LOCK_FOLDER);

      yield* fileSystem.makeDirectory(lock);
      yield* fileSystem.writeFileString(path.join(lock, OWNER_FILE), 'not json');

      const young = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));

      assert.isTrue(Option.isNone(young));

      yield* ageFolder(lock, Duration.sum(STALE_LOCK_AGE, BEYOND));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('as replaceable where it holds nothing, as an older version left it between its two steps', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();

      yield* fileSystem.makeDirectory(path.join(root, LOCK_FOLDER));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('and leaves a stale one alone while another run holds the take-over guard, until the guard is old', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const lock = yield* heldLock(root, gone, 'left-by-a-killed-run');
      const guard = path.join(root, GUARD_FOLDER);

      yield* fileSystem.makeDirectory(guard);

      const young = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));
      const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

      assert.isTrue(Option.isNone(young));
      assert.include(owner, 'left-by-a-killed-run');

      yield* ageFolder(guard, Duration.sum(GUARD_STALE_AGE, BEYOND));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('with a process of another user as alive, a process that has ended as gone', () => {
    return Effect.gen(function* () {
      const live = yield* ownPid();
      const gone = yield* deadPid;
      const asThisUser = yield* isProcessLive(live);
      const goneAlive = yield* isProcessLive(gone);

      assert.isTrue(asThisUser);
      assert.isFalse(goneAlive);

      // For the user `nobody` this test's own process belongs to another user: the signal is refused, not unanswered.
      // Where the test cannot become that user, `setpriv` fails even on `exit 0`, and only the two answers above are checked.
      const canSwitch = yield* probeAsNobody('exit 0');

      if (Option.isSome(canSwitch)) {
        const probed = yield* probeAsNobody(LIVENESS_SCRIPT, `${live}`);

        assert.isTrue(Option.isSome(probed));
      }
    });
  });
});
