import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { InstallState, VersionSource } from '@microeinhundert/updates';
import { Effect, Layer, Option, Schema, Stream } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { launcherSnapshots } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { freePort } from '#tests/helpers/playback/stage-fixtures.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { thisLauncherLayer } from '#tests/helpers/this-launcher.ts';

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

  const head = yield* failed.pipe(provideBuilt(launcherServices(source).pipe(Layer.provideMerge(Layer.merge(stillReportsLayer, thisLauncherLayer)), Layer.provide([Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherQuit, Effect.void)]))));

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
});
