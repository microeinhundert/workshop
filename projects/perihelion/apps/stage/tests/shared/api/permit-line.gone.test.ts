import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping, overridingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Fiber, FileSystem, Function, Path, pipe, PlatformError, Ref, String } from 'effect';
import { TestClock } from 'effect/testing';

import { withPermit } from '#src/shared/api/permit-line.ts';
import { gatedFileSystem, stopOf } from '#tests/helpers/gated-file-system.ts';
import { arrivingNow, GONE_PROCESS, HOST_PROCESS, leavePermit, leaveTicket, LEFT_PERMIT } from '#tests/helpers/permit-files.ts';
import { busyWith, filesIn, heldWork, holding, lineIn, requestOf } from '#tests/helpers/permit-requests.ts';

/**
 * The real file system for a request that clears the permit a killed process left, and where it stands: `before` it
 * clears the permit, and `after` it did, before its next call.
 */
const slowClearing = Effect.gen(function* () {
  const before = yield* stopOf;
  const after = yield* stopOf;
  const isCleared = yield* Ref.make(false);

  const fileSystem = yield* gatedFileSystem((call, path, made) => {
    return Effect.gen(function* () {
      if (yield* Ref.get(isCleared)) {
        yield* after.stand;
      }

      if (call === 'remove' && pipe(path, String.endsWith(LEFT_PERMIT))) {
        yield* before.stand;
        yield* Ref.set(isCleared, true);
      }

      return yield* made;
    });
  });

  return {
    after,
    before,
    fileSystem,
  };
});

/**
 * How the system refuses to remove a file, with a failure of its own for each removal.
 */
const REMOVAL_REFUSED = Effect.failSync(() => {
  return PlatformError.systemError({
    _tag: 'PermissionDenied',
    method: 'remove',
    module: 'FileSystem',
  });
});

/**
 * Runs a request on the line in a folder on which another process left a request: what it answered, and the files left
 * after it.
 */
const runAlone = Effect.fnUntraced(function* (folder: string) {
  const ran = yield* withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran'));
  const left = yield* filesIn(folder);

  return {
    left,
    ran,
  };
});

layer(NodeServices.layer)('A permit line another process left its files on', (it) => {
  it.effect('passes over and removes the ticket and the permit of a process that is gone', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const gone = {
        holder: 'gone',
        process: GONE_PROCESS,
      };

      yield* leaveTicket(folder, gone);
      yield* leavePermit(folder, gone);

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: [],
        ran: 'ran',
      });
    });
  });

  it.effect('passes over and removes the files of a killed process whose id another process has now', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const recycled = {
        holder: 'killed',
        process: HOST_PROCESS,
      };

      yield* leaveTicket(folder, recycled);
      yield* leavePermit(folder, recycled);

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: [],
        ran: 'ran',
      });
    });
  });

  it.effect('passes over and removes a file of the line that holds no record, and leaves alone a file that is none of the line’s', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();

      yield* fileSystem.writeFileString(path.join(folder, LEFT_PERMIT), 'no record');
      yield* fileSystem.writeFileString(path.join(folder, 'notes.txt'), 'no file of the line');

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: ['notes.txt'],
        ran: 'ran',
      });
    });
  });

  it.effect.each([
    {
      name: '0x0000000000001-1',
    },
    {
      name: '1e1-1',
    },
    {
      name: '-00000000000001-1',
    },
    {
      name: '0000000000000.1-1',
    },
  ])('is not held by a permit whose arrival, "$name", is not fifteen digits, and leaves it alone', ({ name }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* leavePermit(folder, {
        holder: 'elsewhere',
        name,
        process: HOST_PROCESS,
      });

      const run = yield* runAlone(folder);

      assert.deepStrictEqual(run, {
        left: [`${name}.permit`],
        ran: 'ran',
      });
    });
  });

  it.effect('never runs beside the permit of a process that lives, whenever it arrived, and leaves it where it is', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const name = yield* arrivingNow;

      yield* leavePermit(folder, {
        holder: 'elsewhere',
        name,
        process: HOST_PROCESS,
      });

      const waiting = yield* forkUntilSleeping(withPermit(line, requestOf('next'))(Effect.succeed('ran')), line.checkInterval);

      yield* TestClock.adjust(line.maximumWait);

      const failure = yield* Effect.flip(Fiber.join(waiting));
      const left = yield* filesIn(folder);

      deepStrictEqual(failure, busyWith(['elsewhere']));
      assert.deepStrictEqual(left, [`${name}.permit`]);
    });
  });

  it.effect('waits behind a killed process whose work still runs, telling so, and runs once that work has ended, its files gone', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const workLeft = yield* Ref.make(true);
      const asked = yield* Ref.make<readonly string[]>([]);
      const queued = yield* Ref.make<readonly string[]>([]);

      const line = {
        ...lineIn(folder),
        isWorkLeft: (name: string) => {
          return Effect.andThen(Ref.update(asked, Array.append(name)), Ref.get(workLeft));
        },
      };

      yield* leavePermit(folder, {
        holder: 'the capture',
        process: GONE_PROCESS,
      });

      const waiting = yield* forkUntilSleeping(
        withPermit(line, {
          ...requestOf('next'),
          onQueued: (ahead) => {
            return Ref.set(queued, ahead);
          },
        })(Effect.succeed('ran')),
        line.checkInterval,
      );

      const kept = yield* filesIn(folder);

      yield* Ref.set(workLeft, false);
      yield* TestClock.adjust(line.checkInterval);

      const ran = yield* Fiber.join(waiting);
      const names = yield* Ref.get(asked);
      const told = yield* Ref.get(queued);
      const left = yield* filesIn(folder);

      assert.strictEqual(ran, 'ran');
      assert.include(kept, LEFT_PERMIT);
      assert.deepStrictEqual(Array.dedupe(names), [pipe(LEFT_PERMIT, String.replace('.permit', ''))]);
      assert.deepStrictEqual(told, ['the capture (its command line has ended, but its program still runs)']);
      assert.deepStrictEqual(left, []);
    });
  });

  it.effect('passes over and removes the files of a request this very process ended but could not take off the line', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const fileSystem = yield* FileSystem.FileSystem;

      const refusing = overridingFileSystem(fileSystem, {
        remove: Function.constant(REMOVAL_REFUSED),
      });

      yield* withPermit(lineIn(folder), requestOf('ended'))(Effect.void).pipe(Effect.provideService(FileSystem.FileSystem, refusing));

      const kept = yield* filesIn(folder);
      const run = yield* runAlone(folder);

      assert.strictEqual(Array.length(kept), 2);
      assert.deepStrictEqual(run, {
        left: [],
        ran: 'ran',
      });
    });
  });

  it.effect('lets no request run beside another, though a third clears a killed process’s permit only once that other took its turn', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const line = lineIn(folder);
      const started = yield* Ref.make<readonly string[]>([]);
      const { after, before, fileSystem } = yield* slowClearing;
      const slow = yield* heldWork('slow', started);

      yield* leavePermit(folder, {
        holder: 'gone',
        process: GONE_PROCESS,
      });
      yield* TestClock.setTime(1);

      // Ends once the slow one sleeps, having decided to wait, and dies where it took its turn instead.
      const slowWaits = yield* withPermit(
        line,
        requestOf('slow'),
      )(slow.work).pipe(
        Effect.provideService(FileSystem.FileSystem, fileSystem),
        (request) => {
          return forkUntilSleeping(request, line.checkInterval);
        },
        Effect.forkChild,
      );

      yield* before.reached;

      // The quicker one arrived a moment before the slow one, and wrote its ticket after it.
      yield* TestClock.setTime(0);
      yield* holding(line, 'quicker', started);
      yield* before.letOn;
      yield* after.reached;
      yield* forkUntilSleeping(withPermit(line, requestOf('next'))(Ref.update(started, Array.append('next'))), line.checkInterval);
      yield* after.letOn;
      yield* Fiber.join(slowWaits);

      const ran = yield* Ref.get(started);

      assert.deepStrictEqual(ran, ['quicker']);
    });
  });
});
