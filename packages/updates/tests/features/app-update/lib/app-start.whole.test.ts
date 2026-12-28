import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Option, Path, Schedule } from 'effect';
import { ChildProcess } from 'effect/process';

import { CHANGED, placed, READY } from '#tests/helpers/known-starts.ts';
import { buildsOf, openedBuilds, recordsOf, type StandInManner, type StandInPlaces } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, type PlacedBuilds } from '#tests/helpers/stand-in-starts.ts';

/**
 * How long a test may take that runs whole changes, longer while other suites run beside it.
 */
const TEST_TIMEOUT = Duration.toMillis(Duration.seconds(90));

/**
 * Opens an app in a process of its own that ends once it has done what its start says, and gives that.
 */
const openedOnce = Effect.fnUntraced(function* ({ bundle, root }: StandInPlaces, { from, version }: { readonly from: string; readonly version: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const program = ChildProcess.make('node', [path.join(import.meta.dirname, '..', '..', '..', 'helpers', 'editor-program.ts')], {
    env: {
      EDITOR_BUNDLE: bundle,
      EDITOR_FROM: from,
      EDITOR_ROOT: root,
      EDITOR_VERSION: version,
    },
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  const run = yield* runProcess(program);

  assert.strictEqual(run.exitCode, 0, run.stderr);

  return yield* fileSystem.readFileString(path.join(root, 'started'));
});

/**
 * Waits until so many builds were opened, as a person sees it, and gives them.
 */
const opensUpTo = (places: StandInPlaces, count: number) => {
  return openedBuilds(places).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      until: (opened) => {
        return opened.length >= count;
      },
    }),
    Effect.timeoutOption(Duration.seconds(30)),
    Effect.map(Option.getOrElse(Array.empty<string>)),
  );
};

/**
 * Waits until the record of the change is at the end it is to come to, and gives what is there of it by then.
 */
const recordUpTo = Effect.fnUntraced(function* (places: StandInPlaces, record: string) {
  yield* recordsOf(places).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      until: Array.contains(record),
    }),
    Effect.timeoutOption(Duration.seconds(30)),
  );

  return yield* recordsOf(places);
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('A change of an app from its start to its end', (it) => {
  it.effect.each<{
    readonly builds: PlacedBuilds;
    readonly manner: StandInManner;
    readonly opened: readonly string[];
    readonly record: string;
  }>([
    {
      builds: CHANGED,
      manner: 'confirms',
      opened: ['1.5.0'],
      record: 'confirmed.json',
    },
    {
      builds: READY,
      manner: 'crashes',
      opened: ['1.5.0', '1.4.0'],
      record: 'refused.json',
    },
  ])(
    'puts a newer app that $manner where it belongs once this one has quit',
    ({ builds, manner, opened, record }) => {
      return Effect.gen(function* () {
        const places = yield* leftHandOver({
          builds: READY,
          manner,
        });

        const told = yield* openedOnce(places, {
          from: places.bundle,
          version: '1.4.0',
        });

        yield* opensUpTo(places, opened.length);

        const records = yield* recordUpTo(places, record);

        // As long as an app that is opened once too often needs to be.
        yield* Effect.sleep(Duration.seconds(1));
        const given = yield* openedBuilds(places);
        const left = yield* buildsOf(places);

        assert.strictEqual(told, 'Leave');
        deepStrictEqual(given, opened);
        deepStrictEqual(left, placed(builds));
        assertSome(Array.head(records), record);
      });
    },
    TEST_TIMEOUT,
  );

  it.effect(
    'opens the app in the place once the one that gives way to it has quit',
    () => {
      return Effect.gen(function* () {
        const places = yield* leftHandOver({
          builds: CHANGED,
          record: {
            stage: 'trial',
          },
        });

        const told = yield* openedOnce(places, {
          from: places.aside,
          version: '1.4.0',
        });

        const opened = yield* opensUpTo(places, 1);

        assert.strictEqual(told, 'Leave');
        deepStrictEqual(opened, ['1.5.0']);
      });
    },
    TEST_TIMEOUT,
  );
});
