import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { Duration, Effect, Fiber, FileSystem } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How long the stand-ins of the tests that interrupt a build's start pause, on the test clock.
 */
export const PAUSE = Duration.seconds(1);

/**
 * The file system in context, with `open`, the claim of a build log, pausing for {@link PAUSE} on the test clock after
 * it did its work.
 */
export const pausingOpen = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  return FileSystem.make({
    ...fileSystem,
    open: (path, options) => {
      return fileSystem.open(path, options).pipe(Effect.tap(Effect.sleep(PAUSE)));
    },
  });
});

/**
 * The file system in context, with `readDirectory`, the listing of the build logs, pausing for {@link PAUSE} on the
 * test clock after it did its work.
 */
export const pausingListing = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  return FileSystem.make({
    ...fileSystem,
    readDirectory: (path, options) => {
      return fileSystem.readDirectory(path, options).pipe(Effect.tap(Effect.sleep(PAUSE)));
    },
  });
});

/**
 * Runs the effect until it pauses for {@link PAUSE} on the test clock, interrupts it during that pause, lets the pause
 * end, and waits for the interruption to finish.
 */
export const interruptedWhilePaused = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const running = yield* forkUntilSleeping(effect, PAUSE);
  const interrupting = yield* running.pipe(Fiber.interrupt, Effect.forkChild);

  yield* TestClock.adjust(PAUSE);
  yield* Fiber.join(interrupting);
});
