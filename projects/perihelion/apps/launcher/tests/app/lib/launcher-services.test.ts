import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { InstallState, VersionSource } from '@microeinhundert/updates';
import { Effect, Layer, Option, Schema, Stream } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { LauncherOpening } from '#src/features/launcher-update/model/launcher-opening.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { launcherSnapshots } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { freePort } from '#tests/helpers/playback/stage-fixtures.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { PLAIN_OPENING, thisLauncherLayer } from '#tests/helpers/this-launcher.ts';
import { LAUNCHER_MACHINE } from '#tests/helpers/whole-launcher-app.ts';

/**
 * What a Launcher that opens gives its services, with a folder of its own.
 */
const openedLayer = (folder: string) => {
  return Layer.mergeAll(Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherOpening, PLAIN_OPENING), Layer.succeed(LauncherQuit, Effect.void));
};

/**
 * Reads a source from the texts of its setting.
 */
const decodeSource = Schema.decodeEffect(VersionSource);

/**
 * A source on this machine that nobody serves.
 */
const goneSource = Effect.gen(function* () {
  const port = yield* freePort;

  return yield* decodeSource({
    list: `http://127.0.0.1:${port}/list.json`,
    publicKeys: ['AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE='],
  });
});

/**
 * The services of a Launcher whose files are in the folder, and which came without its voice.
 */
const servicesIn = (folder: string, source: Option.Option<VersionSource>) => {
  const voice = {
    folder: `${folder}/voice`,
    program: `${folder}/voice-thread.js`,
  };

  return launcherServices(source, voice).pipe(Layer.provideMerge(Layer.merge(stillReportsLayer, thisLauncherLayer)), Layer.provide(openedLayer(folder)));
};

/**
 * What a Launcher with the source shows once its first attempt to download the Stage has failed.
 */
const failedSnapshot = Effect.fnUntraced(function* (source: Option.Option<VersionSource>) {
  const folder = yield* temporaryDirectory();

  const failed = launcherSnapshots.pipe(
    Stream.filter(({ install }) => {
      return InstallState.guards.Failed(install);
    }),
    Stream.runHead,
  );

  const head = yield* failed.pipe(provideBuilt(servicesIn(folder, source)));

  return yield* Effect.fromOption(head);
});

layer(LAUNCHER_MACHINE, {
  excludeTestServices: true,
})('launcherServices', (it) => {
  it.effect('say that there is nowhere to download the Stage from, and run none', () => {
    return Effect.gen(function* () {
      const snapshot = yield* failedSnapshot(Option.none());

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnknown');
      assert.nestedPropertyVal(snapshot, 'run._tag', 'Stopped');
      assert.nestedPropertyVal(snapshot, 'update._tag', 'Off');
      assert.nestedPropertyVal(snapshot, 'launcherUpdate._tag', 'Off');
    });
  });

  it.effect('ask the source they are made with', () => {
    return Effect.gen(function* () {
      const source = yield* goneSource;
      const snapshot = yield* failedSnapshot(Option.some(source));

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnreachable');
    });
  });

  it.effect('keep the setting of the Opening in the folder of the Launcher', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'opening.json': '{"isPlayed":false}',
      });

      const isPlayed = yield* OpeningSetting.use(({ changes }) => {
        return Effect.flatMap(Stream.runHead(changes), Effect.fromOption);
      }).pipe(provideBuilt(servicesIn(folder, Option.none())));

      assert.isFalse(isPlayed);
    });
  });
});
