import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Number, Option, Path, Ref } from 'effect';
import { ChildProcess } from 'effect/process';

import { ageFolder, buildLockServices, deadPid, foreignGuard, foreignLock, heldGuard, heldLock } from '#tests/helpers/build-lock-files.ts';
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
 * The token of the guard a run takes in the middle of another's break of the guard it judged.
 */
const FRESH = 'fresh-holder';

/**
 * When a rival takes the guard in the middle of a break: on the second read of the guard's record (after the break judged
 * it, before it acts on that), or at the move or removal of the guard (after the break's last look).
 */
type Rival = 'move' | 'reread';

/**
 * A case of the break that another run takes the guard in the middle of.
 */
interface RivalCase {
  readonly when: Rival;
}

/**
 * The file system in context, where a run holding a live process takes the guard at the moment the break of the guard it
 * judged gone looks again or acts: the guard's folder is replaced, once, by one that names {@link FRESH}.
 */
const withRival = Effect.fn('withRival')(function* (root: string, when: Rival) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const guard = path.join(root, GUARD_FOLDER);
  const live = yield* ownPid();
  const reads = yield* Ref.make(0);
  const arrived = yield* Ref.make(false);

  /**
   * The rival takes the guard, once.
   */
  const rival = Effect.gen(function* () {
    const already = yield* Ref.getAndSet(arrived, true);

    if (already) {
      return;
    }

    yield* fileSystem.remove(guard, {
      force: true,
      recursive: true,
    });
    yield* heldGuard(root, live, FRESH).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.provideService(Path.Path, path));
  });

  return FileSystem.make({
    ...fileSystem,
    readFile: Effect.fnUntraced(function* (file) {
      if (when === 'reread' && file === path.join(guard, OWNER_FILE)) {
        const count = yield* Ref.updateAndGet(reads, Number.increment);

        if (count === 2) {
          yield* rival;
        }
      }

      return yield* fileSystem.readFile(file);
    }),
    remove: Effect.fnUntraced(function* (file, options) {
      if (when === 'move' && file === guard) {
        yield* rival;
      }

      yield* fileSystem.remove(file, options);
    }),
    rename: Effect.fnUntraced(function* (from, to) {
      if (when === 'move' && from === guard) {
        yield* rival;
      }

      yield* fileSystem.rename(from, to);
    }),
  });
});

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

  it.effect('and leaves a stale one alone while a guard with no record that can be read stands, until that guard is old', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const lock = yield* heldLock(root, gone, 'left-by-a-killed-run');
      const guard = path.join(root, GUARD_FOLDER);

      yield* fileSystem.makeDirectory(guard);
      yield* fileSystem.writeFileString(path.join(guard, OWNER_FILE), 'not json');

      const young = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));
      const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

      assert.isTrue(Option.isNone(young));
      assert.include(owner, 'left-by-a-killed-run');

      yield* ageFolder(guard, Duration.sum(GUARD_STALE_AGE, BEYOND));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('and never breaks a guard whose holder lives, however old: a stalled holder keeps it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const live = yield* ownPid();
      const lock = yield* heldLock(root, gone, 'left-by-a-killed-run');
      const guard = yield* heldGuard(root, live, 'stalled-holder');

      yield* ageFolder(guard, Duration.sum(GUARD_STALE_AGE, BEYOND));

      const outcome = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));
      const held = yield* fileSystem.readFileString(path.join(guard, OWNER_FILE));
      const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

      assert.isTrue(Option.isNone(outcome));
      assert.include(held, 'stalled-holder');
      assert.include(owner, 'left-by-a-killed-run');
    });
  });

  it.effect('and breaks a guard whose holder is gone at once, however young', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;

      yield* heldLock(root, gone, 'left-by-a-killed-run');
      yield* heldGuard(root, gone, 'killed-holder');

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect('and breaks a guard of another host by its age alone', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;

      yield* heldLock(root, gone, 'left-by-a-killed-run');

      const guard = yield* foreignGuard(root, gone, 'another-hosts-holder');
      const young = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeoutOption(NOT_TAKEN));

      assert.isTrue(Option.isNone(young));

      yield* ageFolder(guard, Duration.sum(GUARD_STALE_AGE, BEYOND));

      const token = yield* Effect.scoped(buildLock(root)).pipe(Effect.timeout(TAKEN));

      assert.isString(token);
    });
  });

  it.effect.each<RivalCase>([
    {
      when: 'reread',
    },
    {
      when: 'move',
    },
  ])('and leaves a guard another run took in the middle of the break of the one it judged gone ($when)', ({ when }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const gone = yield* deadPid;
      const lock = yield* heldLock(root, gone, 'left-by-a-killed-run');
      const guard = yield* heldGuard(root, gone, 'killed-holder');

      yield* ageFolder(guard, Duration.sum(GUARD_STALE_AGE, BEYOND));

      const watching = yield* withRival(root, when);
      const outcome = yield* Effect.scoped(buildLock(root)).pipe(Effect.provideService(FileSystem.FileSystem, watching), Effect.timeoutOption(NOT_TAKEN));
      const held = yield* fileSystem.readFileString(path.join(guard, OWNER_FILE));
      const owner = yield* fileSystem.readFileString(path.join(lock, OWNER_FILE));

      assert.isTrue(Option.isNone(outcome));
      assert.include(held, FRESH);
      assert.include(owner, 'left-by-a-killed-run');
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
