import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, Fiber, FileSystem, Number, Ref } from 'effect';

import { withPermit } from '#src/features/engine-line/api/permit-line.ts';
import { gatedFileSystem, stopOf } from '#tests/helpers/gated-file-system.ts';
import { GONE_PROCESS, leavePermit, leaveTicket } from '#tests/helpers/permit-files.ts';
import { filesIn, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

/**
 * More calls on the file system than a request makes until it runs, so the last of them stop a request that runs.
 */
const MOST_CALLS = 50;

/**
 * A folder with a line on which a killed process left its ticket and
 * permit, so that a request on it makes every call one may make.
 */
const lineLeftBehind = Effect.gen(function* () {
  const folder = yield* temporaryDirectory();

  const gone = {
    holder: 'gone',
    process: GONE_PROCESS,
  };

  yield* leaveTicket(folder, gone);
  yield* leavePermit(folder, gone);

  return folder;
});

/**
 * A call on the file system the request is stopped in the middle of: `call` stands for the call
 * made, which ends once `land` lets it, whatever becomes of the request, as the system's do;
 * `begun` ends once the call is under way, `landed` once it has ended. Once the request was told
 * to stop, `isHeld` ends where the call holds it, as one does that is not to be interrupted:
 * where nothing holds it, the interruption takes the request away from the call before that.
 */
const interruptedCall = Effect.gen(function* () {
  const { letOn, reached, stand } = yield* stopOf;
  const held = yield* Deferred.make<void>();
  const begun = yield* Deferred.make<void>();
  const landing = yield* Ref.make<Effect.Effect<unknown>>(Effect.void);

  /**
   * Makes the call in the middle of which the request is stopped.
   */
  const call = Effect.fnUntraced(function* <Value, Failure, Requirements>(made: Effect.Effect<Value, Failure, Requirements>) {
    const fiber = yield* Effect.forkDetach(Effect.andThen(stand, made));

    yield* Ref.set(landing, Fiber.await(fiber));
    yield* reached;
    yield* Deferred.succeed(begun, undefined).pipe(Effect.andThen(Effect.never), Effect.interruptible, Effect.exit);
    yield* Deferred.succeed(held, undefined);

    return yield* Fiber.join(fiber);
  });

  return {
    begun: Deferred.await(begun),
    call,
    isHeld: Deferred.await(held),
    land: letOn,
    landed: Effect.flatten(Ref.get(landing)),
    runs: Effect.andThen(Deferred.succeed(begun, undefined), Effect.never),
  };
});

/**
 * Stops a request in the middle of its n-th call on the file system, or as it runs where it makes
 * fewer: the files on the line after it that were not there before. The call lands once the
 * request has left the line, or, where it holds the request, once the request was told to stop.
 */
const leftByStopAt = Effect.fnUntraced(function* (stopAt: number) {
  const folder = yield* lineLeftBehind;
  const calls = yield* Ref.make(0);
  const { begun, call, isHeld, land, landed, runs } = yield* interruptedCall;
  const before = yield* filesIn(folder);

  const fileSystem = yield* gatedFileSystem((_call, _path, made) => {
    return Effect.flatMap(Ref.updateAndGet(calls, Number.increment), (count) => {
      if (count !== stopAt) {
        return made;
      }

      return call(made);
    });
  });

  // None of the calls the request leaves the line with is one to stop it at.
  const work = Effect.andThen(Ref.set(calls, MOST_CALLS), runs);
  const request = yield* withPermit(lineIn(folder), requestOf('stopped'))(work).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.forkChild);

  yield* begun;

  const stopping = yield* Effect.forkChild(Fiber.interrupt(request));

  yield* Effect.raceFirst(isHeld, Fiber.await(stopping));
  yield* land;
  yield* Fiber.join(stopping);
  yield* landed;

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

  it.effect('leaves the line at once, though the system does not answer its look', () => {
    return Effect.gen(function* () {
      const folder = yield* lineLeftBehind;
      const { reached, stand } = yield* stopOf;
      const before = yield* filesIn(folder);

      const fileSystem = yield* gatedFileSystem((call, _path, made) => {
        // A look alone reads a record; a write lists the folder too.
        if (call !== 'readFile') {
          return made;
        }

        return Effect.andThen(stand, made);
      });

      const request = yield* withPermit(lineIn(folder), requestOf('stopped'))(Effect.never).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.forkChild);

      yield* reached;
      yield* Fiber.interrupt(request);

      const after = yield* filesIn(folder);

      assert.sameMembers(after, before);
    });
  });
});
