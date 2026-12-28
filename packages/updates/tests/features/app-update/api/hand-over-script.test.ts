import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, Fiber, FileSystem, Option, Path, Schedule } from 'effect';

import { recordName } from '#src/features/app-update/model/hand-over-stage.ts';
import { begunRun, ranAfterQuit, ranScript, refusingSystem, SCRIPT_TIMEOUT, UNCHANGED } from '#tests/helpers/hand-over-runs.ts';
import { buildAt, buildsOf, openedBuilds, putStandIn, recordsOf, runsFrom, type StandInManner } from '#tests/helpers/stand-in-apps.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('the script that hands an app over to a newer one', (it) => {
  it.effect(
    'moves nothing while the old app runs, then puts the new one in its place, opens it, and leaves the old one aside once it has confirmed',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('confirms');
        const running = yield* Effect.forkScoped(ranScript(begun));

        yield* Effect.sleep(Duration.millis(700));
        const before = yield* buildsOf(begun.places);

        yield* begun.old.quit;
        const exitCode = yield* Fiber.join(running);
        const after = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(before, UNCHANGED);
        assert.strictEqual(exitCode, 0);
        deepStrictEqual(after, {
          aside: Option.some('1.4.0'),
          bundle: Option.some('1.5.0'),
          staged: Option.none(),
        });
        deepStrictEqual(opened, ['1.5.0']);
        deepStrictEqual(records, ['confirmed.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect.each<{
    readonly manner: StandInManner;
  }>([
    {
      manner: 'crashes',
    },
    {
      manner: 'crashes-at-once',
    },
    {
      manner: 'hangs',
    },
  ])(
    'puts the old app back, says that the new one was refused, and opens the old one where the new one $manner',
    ({ manner }) => {
      return Effect.gen(function* () {
        const begun = yield* begunRun(manner);
        const exitCode = yield* ranAfterQuit(begun);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        assert.strictEqual(exitCode, 0);
        deepStrictEqual(builds, UNCHANGED);
        deepStrictEqual(opened, ['1.5.0', '1.4.0']);
        deepStrictEqual(records, ['refused.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'ends a new app that hangs before it moves it',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('hangs');

        yield* ranAfterQuit(begun);

        // The old app runs from the same path for a second now. The new one would for half a minute.
        const isLeft = yield* runsFrom(begun.places.bundle).pipe(
          Effect.repeat({
            schedule: Schedule.spaced(Duration.millis(500)),
            times: 16,
            while: (isRunning) => {
              return isRunning;
            },
          }),
        );

        assert.isFalse(isLeft);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'changes nothing and opens nothing where the old app does not end in time',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('confirms');
        const exitCode = yield* ranScript(begun);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        assert.strictEqual(exitCode, 0);
        deepStrictEqual(builds, UNCHANGED);
        deepStrictEqual(opened, []);
        deepStrictEqual(records, ['awaited.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'changes nothing and opens nothing where an app that was opened meanwhile has taken the record back',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const begun = yield* begunRun('confirms');

        yield* fileSystem.remove(path.join(begun.places.record, recordName('awaited')));
        const exitCode = yield* ranAfterQuit(begun);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);

        assert.strictEqual(exitCode, 0);
        deepStrictEqual(builds, UNCHANGED);
        deepStrictEqual(opened, []);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'opens the old app where it lies, and says that nothing could be moved, where the system refuses to put any app into the place',
    () => {
      return Effect.gen(function* () {
        const begun = yield* begunRun('confirms');
        const system = yield* refusingSystem(begun.places);

        yield* ranAfterQuit(begun, {}, system);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(builds, {
          aside: Option.some('1.4.0'),
          bundle: Option.none(),
          staged: Option.some('1.5.0'),
        });
        deepStrictEqual(opened, ['1.4.0']);
        deepStrictEqual(records, ['unmoved.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'opens the old app again, and says that the new one could not be moved, where that one is gone',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const begun = yield* begunRun('confirms');

        yield* fileSystem.remove(begun.places.staged, {
          recursive: true,
        });
        yield* ranAfterQuit(begun);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(builds, {
          ...UNCHANGED,
          staged: Option.none(),
        });
        deepStrictEqual(opened, ['1.4.0']);
        deepStrictEqual(records, ['unmoved.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'moves no app into another that lies where the old one is to wait',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const begun = yield* begunRun('confirms');

        yield* putStandIn(begun.places.aside, '1.3.0', 'works');
        yield* ranAfterQuit(begun);
        const builds = yield* buildsOf(begun.places);
        const opened = yield* openedBuilds(begun.places);
        const nested = yield* buildAt(path.join(begun.places.aside, 'Editor.app'));
        const records = yield* recordsOf(begun.places);

        deepStrictEqual(builds, {
          ...UNCHANGED,
          aside: Option.some('1.3.0'),
        });
        deepStrictEqual(opened, ['1.4.0']);
        assertNone(nested);
        deepStrictEqual(records, ['unmoved.json']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'puts the old app back also where the folder the new one came from was removed meanwhile',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const begun = yield* begunRun('hangs');

        yield* begun.old.quit;
        const running = yield* Effect.forkScoped(ranScript(begun));

        const isMoved = yield* buildAt(begun.places.staged).pipe(
          Effect.map(Option.isNone),
          Effect.repeat({
            schedule: Schedule.spaced(Duration.millis(50)),
            times: 200,
            until: (isGone) => {
              return isGone;
            },
          }),
        );

        yield* fileSystem.remove(path.join(begun.places.folder, 'versions'), {
          recursive: true,
        });
        yield* Fiber.join(running);
        const builds = yield* buildsOf(begun.places);

        assertTrue(isMoved);
        deepStrictEqual(builds, UNCHANGED);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'leaves everything beside the app and its record alone',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const begun = yield* begunRun('crashes');
        const { bundle, folder } = begun.places;
        const applications = path.dirname(bundle);

        yield* ranAfterQuit(begun);
        const other = yield* buildAt(path.join(applications, 'Other.app'));
        const beside = yield* fileSystem.readDirectory(applications);
        const kept = yield* fileSystem.readDirectory(folder);
        const text = yield* fileSystem.readFileString(path.join(folder, 'other.txt'));

        assertSome(other, 'another app');
        assert.sameMembers(beside, ['Editor.app', 'Other.app']);
        assert.sameMembers(kept, ['aside', 'hand-over', 'other.txt', 'versions']);
        assert.strictEqual(text, 'something else\n');
      });
    },
    SCRIPT_TIMEOUT,
  );
});
