import { assert, layer } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { readJson, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { AppStart } from '#src/features/app-update/model/app-start.ts';
import type { HandOverStage } from '#src/features/app-update/model/hand-over-stage.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { CHANGED, placed, PLAIN, READY } from '#tests/helpers/known-starts.ts';
import { buildsOf, recordsOf } from '#tests/helpers/stand-in-apps.ts';
import { leftHandOver, type StandInStart, startedStandIn } from '#tests/helpers/stand-in-starts.ts';
import { BROKEN_SEAL } from '#tests/helpers/whole-seal.ts';

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('The start of an app that keeps itself current', (it) => {
  it.effect('opens the app where no newer one is ready', () => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds: {
          bundle: '1.4.0',
        },
      });

      const start = yield* startedStandIn({
        places,
        version: '1.4.0',
      });

      deepStrictEqual(start, PLAIN);
    });
  });

  it.effect('has the app quit where a newer one is ready, and writes down what is to be changed for the new one to find', () => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds: READY,
      });

      const start = yield* startedStandIn({
        places,
        version: '1.4.0',
      });

      const records = yield* recordsOf(places);
      const record = yield* readJson(places.record, 'awaited.json');
      const builds = yield* buildsOf(places);

      deepStrictEqual(start, AppStart.Leave());
      deepStrictEqual(records, ['awaited.json']);
      deepStrictEqual(record, {
        bundle: places.bundle,
        version: '1.5.0',
      });
      deepStrictEqual(builds, placed(READY));
    });
  });

  it.effect.each<{
    readonly from: Partial<Pick<StandInStart, 'from'>>;
    readonly where: string;
  }>([
    {
      from: {},
      where: 'where it can be replaced',
    },
    {
      from: {
        from: '/private/var/folders/xy/AppTranslocation/5B0F2D3C/d/Editor.app',
      },
      where: 'where it still has to move',
    },
  ])('removes what a move that was cut short has left, $where', ({ from }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const places = yield* leftHandOver({
        builds: {
          bundle: '1.4.0',
        },
      });

      yield* writeFiles(places.folder, {
        'moving/Editor.app/Contents/build': '1.4.0\n',
      });

      const start = yield* startedStandIn({
        ...from,
        places,
        version: '1.4.0',
      });

      const isLeft = yield* fileSystem.exists(path.join(places.folder, 'moving'));

      deepStrictEqual(start, PLAIN);
      assert.isFalse(isLeft);
    });
  });

  it.effect('changes over to no app that is not the one of its list any more, and removes it', () => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds: READY,
      });

      const start = yield* startedStandIn({
        places,
        seal: BROKEN_SEAL,
        version: '1.4.0',
      });

      const builds = yield* buildsOf(places);

      deepStrictEqual(start, PLAIN);
      deepStrictEqual(
        builds,
        placed({
          bundle: '1.4.0',
        }),
      );
    });
  });

  it.effect('changes nothing where the app was built without a source', () => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds: READY,
      });

      const start = yield* startedStandIn({
        places,
        source: Option.none(),
        version: '1.4.0',
      });

      deepStrictEqual(start, PLAIN);
    });
  });

  it.effect('changes nothing where the app was opened from the folder of its own update', () => {
    return Effect.gen(function* () {
      const kept = {
        ...READY,
        aside: '1.4.0',
      };

      const places = yield* leftHandOver({
        builds: kept,
      });

      const start = yield* startedStandIn({
        from: places.aside,
        places,
        version: '1.4.0',
      });

      const builds = yield* buildsOf(places);

      deepStrictEqual(start, PLAIN);
      deepStrictEqual(builds, placed(kept));
    });
  });

  it.effect.each<{
    readonly stage: HandOverStage;
    readonly what: string;
  }>([
    {
      stage: 'refused',
      what: 'was refused',
    },
    {
      stage: 'unmoved',
      what: 'could not be moved',
    },
  ])('never changes over to an app again that $what, and says only once that it was set aside', ({ stage }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const places = yield* leftHandOver({
        builds: READY,
        record: {
          stage,
        },
      });

      const opening = {
        places,
        version: '1.4.0',
      };

      yield* startedStandIn(opening);
      const history = yield* readJson(places.folder, 'history.json');

      const again = yield* leftHandOver({
        builds: READY,
      });

      // The refused one is there once more, as one a person copied back would be.
      yield* fileSystem.copy(path.join(again.folder, 'versions'), path.join(places.folder, 'versions'));
      const second = yield* startedStandIn(opening);

      deepStrictEqual(history, {
        damaged: [],
        refused: ['1.5.0'],
        tried: [],
        working: [],
      });
      deepStrictEqual(second, PLAIN);
    });
  });

  it.effect.each([
    {
      text: 'not a record',
      what: 'that cannot be read',
    },
    {
      text: '{"bundle":"Editor.app","version":"1.5.0"}',
      what: 'that names no whole path',
    },
    {
      text: '{"bundle":"/Applications","version":"1.5.0"}',
      what: 'that names no app',
    },
  ])('moves nothing on the word of a record $what, and removes it', ({ text }) => {
    return Effect.gen(function* () {
      const places = yield* leftHandOver({
        builds: CHANGED,
      });

      yield* writeFiles(places.record, {
        'changing.json': text,
      });

      const start = yield* startedStandIn({
        places,
        version: '1.5.0',
      });

      const builds = yield* buildsOf(places);
      const records = yield* recordsOf(places);

      deepStrictEqual(start, PLAIN);
      deepStrictEqual(builds, placed(CHANGED));
      deepStrictEqual(records, []);
    });
  });

  it.effect('opens the app and gives the failure where the folder of the update cannot be used', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const places = yield* leftHandOver({
        builds: READY,
      });

      yield* fileSystem.remove(places.record, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(places.record, 'a file where the folder of the record belongs');

      const start = yield* startedStandIn({
        places,
        version: '1.4.0',
      });

      assertTrue(AppStart.$is('Open')(start));
      const failure = yield* Effect.fromOption(start.failure);

      assert.strictEqual(failure._tag, 'LibraryUnusable');
    });
  });
});
