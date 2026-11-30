import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, Function, Path, PlatformError, Stdio, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { sessionCheckout, withSessionCheckout } from '#src/features/checkout/lib/session-checkout.ts';
import { SESSION_START_DEADLINE } from '#src/shared/model/session-start-deadline.ts';
import { hookStdio, sessionStartInput } from '#tests/helpers/hook-input.ts';
import { worktreeOfInstalledCheckout } from '#tests/helpers/workspace-checkout.ts';

/**
 * How long a slow input takes to arrive.
 */
const READING = Duration.seconds(2);

/**
 * The failure of the session checkout for a session whose standard input is the given stream.
 */
const failureOf = (input: Stream.Stream<string, PlatformError.PlatformError>) => {
  return sessionCheckout.pipe(Effect.provideService(Stdio.Stdio, hookStdio(input)), Effect.flip);
};

layer(NodeServices.layer)('Session checkout', (it) => {
  it.effect('is the worktree an agent works in, not the main checkout around it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { worktree } = yield* worktreeOfInstalledCheckout;

      const checkout = yield* sessionCheckout.pipe(Effect.provideService(Stdio.Stdio, hookStdio(sessionStartInput(path.join(worktree, 'apps', 'site')))));

      assert.strictEqual(checkout, worktree);
    });
  });

  it.effect('is the working directory itself when it is inside no checkout', () => {
    return Effect.gen(function* () {
      const directory = yield* temporaryDirectory();

      const checkout = yield* sessionCheckout.pipe(Effect.provideService(Stdio.Stdio, hookStdio(sessionStartInput(directory))));

      assert.strictEqual(checkout, directory);
    });
  });

  it.effect('fails with HookInputInvalid when its input is not JSON with a working directory', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(Stream.make('not json'));

      assert.strictEqual(failure._tag, 'HookInputInvalid');
      assert.include(failure.message, 'its input is not JSON with a working directory (cwd)');
    });
  });

  it.effect('fails with HookInputInvalid when its standard input cannot be read', () => {
    return Effect.gen(function* () {
      const unreadable = Stream.fail(
        PlatformError.badArgument({
          description: 'stdin closed',
          method: 'read',
          module: 'Stdio',
        }),
      );

      const failure = yield* failureOf(unreadable);

      assert.strictEqual(failure._tag, 'HookInputInvalid');
      assert.include(failure.message, 'its standard input could not be read');
    });
  });

  it.effect('fails with CheckoutSearchFailed when the search for the checkout fails', () => {
    return Effect.gen(function* () {
      const failure = yield* failureOf(sessionStartInput('/no/such/\0folder'));

      assert.strictEqual(failure._tag, 'CheckoutSearchFailed');
      assert.include(failure.message, 'the search for its .git failed');
    });
  });

  it.effect('fails with CheckoutSearchFailed when its input never ends', () => {
    return Effect.gen(function* () {
      const session = yield* failureOf(Stream.never).pipe(Effect.forkScoped);

      yield* TestClock.adjust(SESSION_START_DEADLINE);
      const failure = yield* Fiber.join(session);

      assert.strictEqual(failure._tag, 'CheckoutSearchFailed');
      assert.include(failure.message, `it took longer than ${Duration.format(SESSION_START_DEADLINE)}`);
    });
  });

  it.effect('hands its check what is left of the deadline after reading the input', () => {
    return Effect.gen(function* () {
      const directory = yield* temporaryDirectory();
      const slowInput = Effect.sleep(READING).pipe(Stream.fromEffect, Stream.flatMap(Function.constant(sessionStartInput(directory))));

      const session = yield* withSessionCheckout((root, remaining) => {
        return Effect.succeed({
          remaining,
          root,
        });
      }).pipe(Effect.provideService(Stdio.Stdio, hookStdio(slowInput)), Effect.forkScoped);

      yield* TestClock.adjust(READING);
      const handed = yield* Fiber.join(session);

      assert.strictEqual(handed.root, directory);
      assert.isTrue(Duration.equals(handed.remaining, Duration.subtract(SESSION_START_DEADLINE, READING)));
    });
  });
});
