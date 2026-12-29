import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { InstallState, VersionSource } from '@microeinhundert/updates';
import { Array, Context, Effect, Function, Layer, Option, Ref, Schema, Stream, String } from 'effect';

import { launcherServices } from '#src/app/lib/launcher-services.ts';
import { stageWithServed } from '#src/app/lib/stage-with-served.ts';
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

/**
 * A service of a test, which is the name it was made with.
 */
type Named = string;

/**
 * What serves a Stage, in a test.
 */
class Served extends Context.Service<Served, Named>()('@microeinhundert/perihelion-launcher/tests/app/lib/launcher-services.test/Served') {}

/**
 * The control of a Stage, in a test: the name of what serves it.
 */
class Controlled extends Context.Service<Controlled, Named>()('@microeinhundert/perihelion-launcher/tests/app/lib/launcher-services.test/Controlled') {}

/**
 * Gives a service under a name, and writes down that this opens and that it closes.
 */
const noted = <Given, Needs>(notes: Ref.Ref<readonly string[]>, name: string, given: Effect.Effect<Given, never, Needs>) => {
  /**
   * Writes down what the layer does.
   */
  const note = (what: string) => {
    return Ref.update(notes, Array.append(`${name} ${what}`));
  };

  return Effect.acquireRelease(Effect.andThen(note('opens'), given), Function.constant(note('closes')));
};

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

  it.effect.each([
    {
      control: Served,
      name: 'is built on it',
    },
    {
      control: Effect.succeed('the announcements'),
      name: 'could do without it',
    },
  ])('close the control of the Stage before what serves the Stage, where the control $name', ({ control }) => {
    return Effect.gen(function* () {
      const notes = yield* Ref.make<readonly string[]>([]);
      const servedLayer = Layer.effect(Served, noted(notes, 'what serves', Effect.succeed('the announcements')));
      const stageLayer = Layer.effect(Controlled, noted(notes, 'the control', control));

      const name = yield* Effect.zipWith(Controlled, Served, String.concat).pipe(provideBuilt(stageWithServed(stageLayer, servedLayer)));
      const noticed = yield* Ref.get(notes);

      assert.strictEqual(name, 'the announcementsthe announcements');
      assert.deepStrictEqual(noticed, ['what serves opens', 'the control opens', 'the control closes', 'what serves closes']);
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
