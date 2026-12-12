import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Layer, Option, Path, Predicate } from 'effect';
import { TestConsole } from 'effect/testing';

import { LOCK_FOLDER, LOCK_TOKEN_VARIABLE, ownPid } from '#src/shared/lib/build-lock-owner.ts';
import { buildLock, underBuildLock } from '#src/shared/lib/build-lock.ts';
import { buildLockServices, heldGuard, heldLock } from '#tests/helpers/build-lock-files.ts';
import { withEnvironment } from '#tests/helpers/environment.ts';

/**
 * How long a test of a guard that is never free may take: the wait for it is twenty seconds.
 */
const WAIT_TIMEOUT = Duration.seconds(40);

// A live clock, since the waits run on it; the tests run at once, since each waits twenty seconds.
layer(Layer.mergeAll(buildLockServices, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  concurrent: true,
  excludeTestServices: true,
})('The build lock, where the take-over guard is never free', (it) => {
  it.effect(
    'fails the build that would take its parent’s lock over, instead of waiting for a lock its parent holds',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory();
        const live = yield* ownPid();

        yield* heldLock(root, live, 'parents-token');
        yield* heldGuard(root, live, 'another-holder');

        const failure = yield* underBuildLock(root, Effect.void).pipe(
          withEnvironment({
            [LOCK_TOKEN_VARIABLE]: 'parents-token',
          }),
          Effect.flip,
          Effect.timeoutOption(Duration.seconds(30)),
        );

        assert.isTrue(Option.exists(failure, Predicate.isTagged('PackFailed')));
      });
    },
    Duration.toMillis(WAIT_TIMEOUT),
  );

  it.effect(
    'logs a warning that names the lock where a release never got the guard, and leaves the lock',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* temporaryDirectory();
        const live = yield* ownPid();
        const lock = path.join(root, LOCK_FOLDER);

        yield* Effect.scoped(
          Effect.gen(function* () {
            yield* buildLock(root);
            yield* heldGuard(root, live, 'another-holder');
          }),
        );

        const seen = yield* TestConsole.logLines;
        const stays = yield* fileSystem.exists(lock);

        assert.deepInclude(seen, {
          annotations: {
            lock,
          },
          message: 'build_lock_not_released',
        });
        assert.isTrue(stays);
      });
    },
    Duration.toMillis(WAIT_TIMEOUT),
  );
});
