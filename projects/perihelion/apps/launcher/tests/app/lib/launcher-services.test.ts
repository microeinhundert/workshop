import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Layer, Option, Schema, Stream } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageSource } from '#src/features/install/model/stage-source.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { launcherSnapshots } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { freePort } from '#tests/helpers/playback/stage-fixtures.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';

/**
 * Reads a source from the texts of its setting.
 */
const decodeSource = Schema.decodeEffect(StageSource);

/**
 * A source on this machine that nobody serves.
 */
const goneSource = Effect.gen(function* () {
  const port = yield* freePort;

  return yield* decodeSource({
    list: `http://127.0.0.1:${port}/list.json`,
    publicKey: '',
  });
});

/**
 * The services of a Launcher whose files are in the folder, and which came without its voice.
 */
const servicesIn = (folder: string, source: Option.Option<StageSource>) => {
  const voice = {
    folder: `${folder}/voice`,
    program: `${folder}/voice-thread.js`,
  };

  return launcherServices(source, voice).pipe(Layer.provideMerge(stillReportsLayer), Layer.provide(Layer.succeed(LauncherFolder, folder)));
};

/**
 * What a Launcher with the source shows once its first attempt to download the Stage has failed.
 */
const failedSnapshot = Effect.fnUntraced(function* (source: Option.Option<StageSource>) {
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

layer(NodeServices.layer, {
  excludeTestServices: true,
})('launcherServices', (it) => {
  it.effect('say that there is nowhere to download the Stage from, and run none', () => {
    return Effect.gen(function* () {
      const snapshot = yield* failedSnapshot(Option.none());

      assert.nestedPropertyVal(snapshot, 'install.failure._tag', 'SourceUnknown');
      assert.nestedPropertyVal(snapshot, 'run._tag', 'Stopped');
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
