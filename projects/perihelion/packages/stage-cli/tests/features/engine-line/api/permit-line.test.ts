import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping, temporaryDirectory, untilSleeping } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Path, pipe, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { EngineLineUnusable } from '#src/features/engine-line/model/engine-line-failures.ts';
import { busyWith, filesIn, heldWork, holding, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

layer(NodeServices.layer)('A fair permit line', (it) => {
  it.effect('runs a lone request at once and leaves no file behind', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const ran = yield* withPermit(lineIn(folder), requestOf('alone'))(Effect.succeed('ran'));
      const left = yield* filesIn(folder);

      assert.strictEqual(ran, 'ran');
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('lets requests run one at a time in the order they arrived', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const first = yield* holding(line, 'first', started);

      yield* TestClock.adjust(Duration.millis(1));

      const second = yield* heldWork('second', started);
      const secondFiber = yield* forkUntilSleeping(withPermit(line, requestOf('second'))(second.work), line.checkInterval);

      yield* TestClock.adjust(Duration.millis(1));

      const third = yield* heldWork('third', started);
      const thirdFiber = yield* forkUntilSleeping(withPermit(line, requestOf('third'))(third.work), line.checkInterval);
      const whileFirst = yield* Ref.get(started);

      yield* first.release;
      yield* Fiber.join(first.fiber);
      yield* TestClock.adjust(Duration.seconds(1));
      yield* second.begun;
      yield* untilSleeping(thirdFiber, line.checkInterval);

      const whileSecond = yield* Ref.get(started);

      yield* second.release;
      yield* Fiber.join(secondFiber);
      yield* TestClock.adjust(Duration.seconds(1));
      yield* third.begun;
      yield* third.release;
      yield* Fiber.join(thirdFiber);

      const afterAll = yield* Ref.get(started);
      const left = yield* filesIn(folder);

      assert.deepStrictEqual([whileFirst, whileSecond, afterAll], [['first'], ['first', 'second'], ['first', 'second', 'third']]);
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('lets as many requests run at once as the line has permits', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const line = {
        ...lineIn(folder),
        permits: 2,
      };

      const started = yield* Ref.make<readonly string[]>([]);

      yield* holding(line, 'first', started);
      yield* TestClock.adjust(Duration.millis(1));
      yield* holding(line, 'second', started);
      yield* TestClock.adjust(Duration.millis(1));
      yield* forkUntilSleeping(withPermit(line, requestOf('third'))(Ref.update(started, Array.append('third'))), line.checkInterval);

      const running = yield* Ref.get(started);

      assert.deepStrictEqual(running, ['first', 'second']);
    });
  });

  it.effect('tells a request once that it waits, naming the holders ahead, and fails it with its busy failure once its wait is over the limit', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const queued = yield* Ref.make<readonly (readonly string[])[]>([]);
      const first = yield* holding(line, 'first', started);

      const waiting = yield* forkUntilSleeping(
        withPermit(line, {
          ...requestOf('second'),
          onQueued: (ahead) => {
            return Ref.update(queued, Array.append(ahead));
          },
        })(Effect.succeed('ran')),
        line.checkInterval,
      );

      yield* TestClock.adjust(line.maximumWait);

      const failure = yield* Effect.flip(Fiber.join(waiting));

      yield* first.release;
      yield* Fiber.join(first.fiber);

      const told = yield* Ref.get(queued);
      const left = yield* filesIn(folder);

      deepStrictEqual(failure, busyWith(['first']));
      assert.deepStrictEqual(told, [['first']]);
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('names in its busy failure the holders its last look found, though one has ended since, and looks no more', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const line = {
        ...lineIn(folder),
        maximumWait: Duration.millis(1500),
      };

      const started = yield* Ref.make<readonly string[]>([]);
      const first = yield* holding(line, 'first', started);
      const waiting = yield* forkUntilSleeping(withPermit(line, requestOf('second'))(Effect.succeed('ran')), line.checkInterval);

      yield* TestClock.adjust(line.checkInterval);
      yield* untilSleeping(waiting, line.checkInterval);
      yield* first.release;
      yield* Fiber.join(first.fiber);
      yield* TestClock.adjust(Duration.millis(500));

      const failure = yield* Effect.flip(Fiber.join(waiting));

      deepStrictEqual(failure, busyWith(['first']));
    });
  });

  it.effect('fails with EngineLineUnusable, naming the folder, where the line’s folder cannot be made', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const folder = path.join(root, 'file', 'EngineLine');

      yield* fileSystem.writeFileString(path.join(root, 'file'), '');

      const failure = yield* Effect.flip(withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran')));

      assert.instanceOf(failure, EngineLineUnusable);
      assert.isTrue(pipe(failure.message, String.startsWith(`The engine line in ${folder} could not be used: `)));
    });
  });
});
