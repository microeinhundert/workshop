import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Option, Path, PlatformError } from 'effect';

import { guarded } from '#src/shared/lib/build-lock-guard.ts';
import { GUARD_FOLDER, hostId, LOCK_TOKEN_VARIABLE, OWNER_FILE, ownPid } from '#src/shared/lib/build-lock-owner.ts';
import { buildLock, underBuildLock } from '#src/shared/lib/build-lock.ts';
import { buildLockServices, heldGuard, heldLock } from '#tests/helpers/build-lock-files.ts';
import { withEnvironment } from '#tests/helpers/environment.ts';

// A live clock, since the runners wait for one another on it.
layer(buildLockServices, {
  excludeTestServices: true,
})('The build lock and its take-over guard', (it) => {
  it.effect('lets go of the guard only while it names its own token: a guard another run holds by then stays', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const guard = path.join(root, GUARD_FOLDER);
      const live = yield* ownPid();
      const host = yield* hostId();

      const ran = yield* guarded(
        root,
        {
          host,
          pid: live,
        },
        Effect.gen(function* () {
          // The guard was broken under this run and another run holds it now.
          yield* fileSystem.remove(guard, {
            recursive: true,
          });
          yield* heldGuard(root, live, 'the-next-holder');
        }),
      );

      const held = yield* fileSystem.readFileString(path.join(guard, OWNER_FILE));

      assert.isTrue(Option.isSome(ran));
      assert.include(held, 'the-next-holder');
    });
  });

  it.effect('keeps waiting where the look at a lock for a take-over fails, instead of ending the wait with that failure', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const live = yield* ownPid();
      const lock = yield* heldLock(root, live, 'live-run');

      const refusing = FileSystem.make({
        ...fileSystem,
        readFile: (file) => {
          if (file === path.join(lock, OWNER_FILE)) {
            return Effect.fail(
              PlatformError.systemError({
                _tag: 'PermissionDenied',
                method: 'readFile',
                module: 'FileSystem',
              }),
            );
          }

          return fileSystem.readFile(file);
        },
      });

      const outcome = yield* Effect.scoped(buildLock(root)).pipe(Effect.provideService(FileSystem.FileSystem, refusing), Effect.timeoutOption(Duration.millis(500)));

      assert.isTrue(Option.isNone(outcome));
    });
  });

  it.effect(
    'interrupts a build that waits to take its parent’s lock over, at once',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const live = yield* ownPid();

        yield* heldLock(root, live, 'parents-token');
        yield* heldGuard(root, live, 'another-holder');

        const fiber = yield* underBuildLock(root, Effect.void).pipe(
          withEnvironment({
            [LOCK_TOKEN_VARIABLE]: 'parents-token',
          }),
          Effect.forkChild,
        );

        yield* Effect.sleep(Duration.millis(300));

        const interrupted = yield* Fiber.interrupt(fiber).pipe(Effect.timeoutOption(Duration.seconds(2)));

        assert.isTrue(Option.isSome(interrupted));
      });
    },
    10_000,
  );
});
