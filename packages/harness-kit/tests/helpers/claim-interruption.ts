import { forkUntilSleeping } from '@studio/test-kit/shared/lib/sleeping-fiber.ts';
import { Duration, Effect, Fiber, FileSystem } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How long the stand-in file system below pauses, on the test clock, once a file is claimed.
 */
const PAUSE = Duration.seconds(1);

/**
 * The file system in context, with `open` and `link` pausing for {@link PAUSE} on the test clock after they did their
 * work, as a call interrupted at its deadline between claiming a file and using it.
 */
const pausingFileSystem = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  return FileSystem.make({
    ...fileSystem,
    link: (from, to) => {
      return fileSystem.link(from, to).pipe(Effect.andThen(Effect.sleep(PAUSE)));
    },
    open: (path, options) => {
      return fileSystem.open(path, options).pipe(Effect.tap(Effect.sleep(PAUSE)));
    },
  });
});

/**
 * Runs the effect on a file system that pauses once a file is claimed (with `open` or `link`), interrupts it during
 * that pause, lets the pause end, and waits for the interruption to finish.
 */
export const interruptedAfterClaim = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, FileSystem.FileSystem | Requirements>) {
  const fileSystem = yield* pausingFileSystem;
  const running = yield* forkUntilSleeping(effect.pipe(Effect.provideService(FileSystem.FileSystem, fileSystem)), PAUSE);
  const interrupting = yield* running.pipe(Fiber.interrupt, Effect.forkChild);

  yield* TestClock.adjust(PAUSE);
  yield* Fiber.join(interrupting);
});
