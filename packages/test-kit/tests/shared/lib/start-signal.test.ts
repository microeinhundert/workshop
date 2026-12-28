import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Path, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { startSignal, untilWritten } from '#src/shared/lib/start-signal.ts';
import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

layer(NodeServices.layer)('The waits for a step that has started', (it) => {
  it.effect('startSignal waits until the step says so', () => {
    return Effect.gen(function* () {
      const { give, started } = yield* startSignal('the step');
      const order = yield* Ref.make<readonly string[]>([]);
      const waiting = yield* started.pipe(Effect.andThen(Ref.update(order, Array.append('waited'))), Effect.forkChild);

      yield* Effect.yieldNow;
      yield* Ref.update(order, Array.append('started'));
      yield* give;
      yield* Fiber.join(waiting);

      const seen = yield* Ref.get(order);

      assert.deepStrictEqual(seen, ['started', 'waited']);
    });
  });

  it.effect('untilWritten waits until the file is there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const file = path.join(folder, 'started');
      const order = yield* Ref.make<readonly string[]>([]);
      const waiting = yield* untilWritten(file).pipe(Effect.andThen(Ref.update(order, Array.append('waited'))), Effect.forkChild);

      // Live clock: long enough for several looks at the real folder.
      yield* TestClock.withLive(Effect.sleep(Duration.millis(50)));
      yield* Ref.update(order, Array.append('written'));
      yield* fileSystem.writeFileString(file, '');
      yield* Fiber.join(waiting);

      const seen = yield* Ref.get(order);

      assert.deepStrictEqual(seen, ['written', 'waited']);
    });
  });

  it.effect('untilWritten fails the test with a defect that names a file nobody writes', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const file = path.join(folder, 'started');

      const defect = yield* untilWritten(file, Duration.millis(50)).pipe(
        Effect.as(''),
        Effect.catchDefect((cause) => {
          return Effect.succeed(thrownText(cause));
        }),
      );

      assert.strictEqual(defect, `The writing of ${file} did not end within 50ms of real time`);
    });
  });
});
