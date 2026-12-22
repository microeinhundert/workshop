import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { ownProcessId } from '@microeinhundert/effect-kit';
import { overridingFileSystem, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Function, Path, pipe, String } from 'effect';
import { TestClock } from 'effect/testing';

import { type PermitLine, withPermit } from '#src/shared/api/permit-line.ts';
import { EngineLineBusy, EngineLineUnusable } from '#src/shared/model/engine-line-failures.ts';
import { GONE_PROCESS, leavePermit, permitText } from '#tests/helpers/permit-files.ts';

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
 * A request of a holder whose wait is not told and whose busy failure names the holders ahead as its message.
 */
const requestOf = (holder: string) => {
  return {
    busy: (ahead: readonly string[]) => {
      return EngineLineBusy.make({
        message: Array.join(ahead, ', '),
      });
    },
    holder,
    onQueued: Function.constant(Effect.void),
  };
};

/**
 * Lets the forked request finish the file work the test clock does not wait for.
 */
const settle = TestClock.withLive(Effect.sleep(Duration.millis(100)));

/**
 * The step on the permit's file before which another request takes the permit: this request's claim (`link`), or its
 * moving aside of a permit it judged gone (`rename`).
 */
type RacedStep = 'link' | 'rename';

/**
 * The path of the step's two that names the permit's file where the step is the raced one: the target of a claim, the
 * source of a moving aside.
 */
const racedPath = (step: RacedStep, from: string, to: string) => {
  if (step !== 'link') {
    return from;
  }

  return to;
};

/**
 * The file system of a request on the line in a folder, with which another request, `quicker`, takes the line's permit
 * just before this request's own step on the permit's file, as a request of another process may at any moment.
 */
const quickerBefore = Effect.fnUntraced(function* (folder: string, step: RacedStep) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const slot = path.join(folder, 'permit-0');
  const process = yield* ownProcessId;
  const quicker = yield* permitText('quicker', process);

  /**
   * The raced step: `quicker` writes its permit first where the step is on the permit's file.
   */
  const raced = Effect.fnUntraced(function* (from: string, to: string) {
    if (racedPath(step, from, to) === slot) {
      yield* fileSystem.writeFileString(slot, quicker);
    }

    return yield* fileSystem[step](from, to);
  });

  return overridingFileSystem(fileSystem, {
    [step]: raced,
  });
});

/**
 * Runs a request on the line in a folder past its maximum wait, `quicker` taking the permit before the raced step: how
 * it ended, and the line's permit then.
 */
const runPastWait = Effect.fnUntraced(function* (folder: string, step: RacedStep) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const raced = yield* quickerBefore(folder, step);
  const waiting = yield* withPermit(lineIn(folder), requestOf('next'))(Effect.succeed('ran')).pipe(Effect.provideService(FileSystem.FileSystem, raced), Effect.forkChild);

  yield* settle;
  yield* TestClock.adjust(Duration.seconds(11));
  yield* settle;

  const failure = yield* Effect.flip(Fiber.join(waiting));
  const permit = yield* fileSystem.readFileString(path.join(folder, 'permit-0'));

  return {
    failure,
    permit,
  };
});

layer(NodeServices.layer)('A fair permit line when requests race', (it) => {
  it.effect('keeps waiting where another request takes the free permit between its look and its claim', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { failure, permit } = yield* runPastWait(folder, 'link');

      deepStrictEqual(
        failure,
        EngineLineBusy.make({
          message: 'quicker',
        }),
      );
      assert.include(permit, '"holder":"quicker"');
    });
  });

  it.effect('puts back a permit another request took after it judged the one before gone, and waits behind it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      yield* leavePermit(folder, 'gone', GONE_PROCESS);

      const { failure, permit } = yield* runPastWait(folder, 'rename');

      deepStrictEqual(
        failure,
        EngineLineBusy.make({
          message: 'quicker',
        }),
      );
      assert.include(permit, '"holder":"quicker"');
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
