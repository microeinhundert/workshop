import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, FileSystem, Number, Ref } from 'effect';

import { withPermit } from '#src/shared/api/permit-line.ts';
import { gatedFileSystem, stopOf } from '#tests/helpers/gated-file-system.ts';
import { GONE_PROCESS, leavePermit, leaveTicket } from '#tests/helpers/permit-files.ts';
import { filesIn, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

/**
 * More calls on the file system than a request makes until it runs, so the last of them stop a request that runs.
 */
const MOST_CALLS = 50;

/**
 * Enough turns of the scheduler for a request that can be stopped to begin leaving the line, which its first call
 * shows.
 */
const TURNS = 16;

/**
 * Stops a request, on a line on which a killed process left its ticket and permit, while its n-th call on the file
 * system is under way, or as it runs where it makes fewer: the files on the line after it that were not there before. A
 * call under way ends whatever becomes of the request, as the system's do, and after the request left the line where
 * the request leaves without waiting for it.
 */
const leftByStopAt = Effect.fnUntraced(function* (stopAt: number) {
  const folder = yield* temporaryDirectory();
  const calls = yield* Ref.make(0);
  const underWay = yield* Ref.make<Effect.Effect<unknown>>(Effect.void);
  const { letOn, reached, stand } = yield* stopOf;

  const gone = {
    holder: 'gone',
    process: GONE_PROCESS,
  };

  yield* leaveTicket(folder, gone);
  yield* leavePermit(folder, gone);

  const before = yield* filesIn(folder);

  const fileSystem = yield* gatedFileSystem((_call, _path, made) => {
    return Effect.gen(function* () {
      if ((yield* Ref.updateAndGet(calls, Number.increment)) !== stopAt) {
        return yield* made;
      }

      const landing = yield* Effect.forkDetach(Effect.andThen(stand, made));

      yield* Ref.set(underWay, Fiber.await(landing));

      return yield* Fiber.join(landing);
    });
  });

  /**
   * The work of the request, which stands until it is stopped: none of the calls it leaves the line with is one to stop
   * it at.
   */
  const work = Effect.gen(function* () {
    yield* Ref.set(calls, MOST_CALLS);
    yield* stand;

    return yield* Effect.never;
  });

  const request = yield* withPermit(lineIn(folder), requestOf('stopped'))(work).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.forkChild);

  yield* reached;

  const callsBefore = yield* Ref.get(calls);
  const stopping = yield* Effect.forkChild(Fiber.interrupt(request));

  yield* Effect.repeat(Effect.yieldNow, {
    times: TURNS,
  });

  // It leaves the line while its call is still under way: the call ends only once it has left.
  if ((yield* Ref.get(calls)) > callsBefore) {
    yield* Fiber.join(stopping);
  }

  yield* letOn;
  yield* Fiber.join(stopping);
  yield* Effect.flatten(Ref.get(underWay));

  const after = yield* filesIn(folder);

  return Array.difference(after, before);
});

layer(NodeServices.layer)('A request on a permit line that is stopped', (it) => {
  it.effect('leaves no file of its own behind, whichever call on the file system is under way and also as it runs', () => {
    return Effect.gen(function* () {
      const left = yield* Effect.forEach(Array.range(1, MOST_CALLS), leftByStopAt, {
        concurrency: 8,
      });

      assert.deepStrictEqual(Array.flatten(left), []);
    });
  });
});
