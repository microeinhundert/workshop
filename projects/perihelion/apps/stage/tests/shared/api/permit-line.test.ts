import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Exit, Fiber, FileSystem, Function, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { type PermitLine, withPermit } from '#src/shared/api/permit-line.ts';
import { EngineLineBusy } from '#src/shared/model/engine-line-failures.ts';
import { GONE_PROCESS, leavePermit, leaveTicket } from '#tests/helpers/permit-files.ts';

/**
 * A line of one permit in a folder, checked every second and waited on for ten seconds at most.
 */
const lineIn = (folder: string): PermitLine => {
  return {
    checkInterval: Duration.seconds(1),
    folder,
    maximumWait: Duration.seconds(10),
    permits: 1,
  };
};

/**
 * The busy failure of a test's request: the holders ahead, as its message.
 */
const busyWith = (ahead: readonly string[]) => {
  return EngineLineBusy.make({
    message: Array.join(ahead, ', '),
  });
};

/**
 * A request of a holder whose wait is not told and whose busy failure names the holders ahead.
 */
const requestOf = (holder: string) => {
  return {
    busy: busyWith,
    holder,
    onQueued: Function.constant(Effect.void),
  };
};

/**
 * Lets the forked requests finish the file work the test clock does not wait for.
 */
const settle = TestClock.withLive(Effect.sleep(Duration.millis(100)));

/**
 * A request of a holder whose work records its start and then holds the permit until released.
 */
const holding = Effect.fnUntraced(function* (line: PermitLine, holder: string, started: Ref.Ref<readonly string[]>) {
  const release = yield* Deferred.make<void>();

  const fiber = yield* Effect.forkChild(
    withPermit(
      line,
      requestOf(holder),
    )(
      Effect.gen(function* () {
        yield* Ref.update(started, Array.append(holder));
        yield* Deferred.await(release);
      }),
    ),
  );

  yield* settle;

  return {
    fiber,
    release: Deferred.succeed(release, undefined),
  };
});

/**
 * The names of the files in a folder.
 */
const filesIn = (folder: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.readDirectory(folder);
  });
};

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

  it.effect('lets requests run one at a time in the order they arrived, however they check', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const first = yield* holding(line, 'first', started);

      yield* TestClock.adjust(Duration.millis(1));

      const second = yield* holding(line, 'second', started);

      yield* TestClock.adjust(Duration.millis(1));

      const third = yield* holding(line, 'third', started);
      const whileFirst = yield* Ref.get(started);

      yield* first.release;
      yield* TestClock.adjust(Duration.seconds(1));
      yield* settle;

      const afterFirst = yield* Ref.get(started);

      yield* second.release;
      yield* TestClock.adjust(Duration.seconds(1));
      yield* settle;
      yield* third.release;
      yield* Fiber.join(third.fiber);

      const afterAll = yield* Ref.get(started);
      const left = yield* filesIn(folder);

      assert.deepStrictEqual([whileFirst, afterFirst, afterAll], [['first'], ['first', 'second'], ['first', 'second', 'third']]);
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('passes over and removes the ticket and the permit a process that is gone left behind', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* leaveTicket(folder, 'gone', GONE_PROCESS);
      yield* leavePermit(folder, 'gone', GONE_PROCESS);

      const ran = yield* withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran'));
      const left = yield* filesIn(folder);

      assert.strictEqual(ran, 'ran');
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('never runs beside a permit a live process holds, even where no ticket is ahead of it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const process = yield* ownProcessId;

      yield* leavePermit(folder, 'elsewhere', process);

      const waiting = yield* Effect.forkChild(withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran')));

      yield* settle;
      yield* TestClock.adjust(Duration.seconds(11));
      yield* settle;

      const exit = yield* Fiber.await(waiting);
      const left = yield* filesIn(folder);

      assert.deepStrictEqual(exit, Exit.fail(busyWith(['elsewhere'])));
      assert.deepStrictEqual(left, ['permit-0']);
    });
  });

  it.effect('tells a request once that it waits, naming the holders ahead, and fails it with its busy failure once its wait is over the limit', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const queued = yield* Ref.make<readonly (readonly string[])[]>([]);
      const first = yield* holding(line, 'first', started);

      const waiting = yield* Effect.forkChild(
        withPermit(line, {
          ...requestOf('second'),
          onQueued: (ahead) => {
            return Ref.update(queued, Array.append(ahead));
          },
        })(Effect.succeed('ran')),
      );

      yield* settle;
      yield* TestClock.adjust(Duration.seconds(11));
      yield* settle;

      const exit = yield* Fiber.await(waiting);

      yield* first.release;
      yield* Fiber.join(first.fiber);

      const told = yield* Ref.get(queued);
      const left = yield* filesIn(folder);

      assert.deepStrictEqual(exit, Exit.fail(busyWith(['first'])));
      assert.deepStrictEqual(told, [['first']]);
      assert.deepStrictEqual(left, []);
    });
  });
});
