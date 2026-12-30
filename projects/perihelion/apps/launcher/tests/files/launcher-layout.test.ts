import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Context, Duration, Effect, FileSystem, Layer, Option, Schema } from 'effect';
import type { ElectronApplication, Page } from 'playwright';

import { crowdedOn } from '#tests/helpers/crowded.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { resizeInElectron } from '#tests/helpers/in-electron.ts';
import type { KeptAnswer, MeasuredScreen } from '#tests/helpers/measured-screen.ts';
import { MEASURED_SCREENS } from '#tests/helpers/measured-screens.ts';
import { openedLauncher, stepped } from '#tests/helpers/opened-launcher.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';
import { HeldState } from '#tests/stand-in/stand-in-services.ts';

/**
 * How long the build may take on a loaded machine.
 */
const BUILD_TIMEOUT = Duration.minutes(2);

/**
 * How long Electron's start and every size of one screen may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The width and height of a window.
 */
type WindowSize = readonly [number, number];

/**
 * The smallest and the largest window, the one the Launcher opens with, and the two corners between them.
 */
const SIZES: readonly WindowSize[] = [
  [960, 600],
  [1152, 720],
  [1440, 900],
  [960, 900],
  [1440, 600],
];

/**
 * Where nothing is sent, so that the build can report.
 */
const NOWHERE = 'http://perihelion@127.0.0.1:9/1';

/**
 * Writes the state the stand-in is held in.
 */
const encodeSnapshot = Schema.encodeEffect(HeldState);

/**
 * A build of the Launcher with stand-ins.
 */
interface BuiltLauncher {
  readonly folder: string;
}

/**
 * The build that every screen is opened from, waited for before the first one.
 */
class LauncherBuild extends Context.Service<LauncherBuild, BuiltLauncher>()('@microeinhundert/perihelion-launcher/tests/files/launcher-layout.test/LauncherBuild') {
  static readonly layer = Layer.effect(
    LauncherBuild,
    Effect.map(builtLauncher('tests/stand-in'), (folder) => {
      return {
        folder,
      };
    }),
  );
}

/**
 * Makes the folder the Launcher keeps its files in, with the answer that was given before.
 */
const folderWith = Effect.fnUntraced(function* (answer: KeptAnswer) {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = `${folder}/reports.json`;

  if (answer === 'agreed') {
    yield* fileSystem.writeFileString(file, '{"areSent":true}');
  }

  if (answer === 'declined') {
    yield* fileSystem.writeFileString(file, '{"areSent":false}');
  }

  if (answer === 'blocked') {
    yield* fileSystem.makeDirectory(`${file}/in-the-way`, {
      recursive: true,
    });
  }

  return folder;
});

/**
 * Opens the screen, on which nothing moves, so each size is measured as it stays.
 */
const openedScreen = Effect.fnUntraced(function* ({ answer, presses, state }: MeasuredScreen) {
  const launcherBuild = yield* LauncherBuild;
  const folder = yield* folderWith(answer);
  const held = yield* encodeSnapshot(state());

  const { application, page } = yield* openedLauncher(launcherBuild.folder, {
    PERIHELION_SENTRY_DSN: NOWHERE,
    STAND_IN_FOLDER: folder,
    STAND_IN_REFUSES_TO_QUIT: 'true',
    STAND_IN_STATE: held,
  });

  yield* Effect.promise(() => {
    return page.emulateMedia({
      reducedMotion: 'reduce',
    });
  });
  yield* Effect.promise(() => {
    return page.getByRole('heading').waitFor();
  });
  yield* Effect.forEach(
    presses,
    (step) => {
      return stepped(page, step);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {
    application,
    page,
  };
});

/**
 * Makes the window this large, and waits until its page is.
 */
const resized = Effect.fnUntraced(function* (application: ElectronApplication, page: Page, size: WindowSize) {
  yield* Effect.promise(() => {
    return application.evaluate(resizeInElectron, size);
  });
  yield* Effect.promise(() => {
    return page.waitForFunction(([width, height]) => {
      return innerWidth === width && innerHeight === height;
    }, size);
  });
});

/**
 * What is crowded on a screen at every size of the window.
 */
const crowdedAtSizes = Effect.fnUntraced(function* (screen: MeasuredScreen) {
  const { application, page } = yield* openedScreen(screen);

  return yield* Effect.forEach(
    SIZES,
    Effect.fnUntraced(function* (size) {
      yield* resized(application, page, size);

      const crowded = yield* crowdedOn(page, size);

      return {
        crowded,
        size,
      };
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * What the test expects of every size.
 */
const ROOMY = Array.map(SIZES, (size) => {
  return {
    crowded: Array.empty<string>(),
    size,
  };
});

// Skipped as a whole, so that nothing is built where no Electron runs. Several screens at once, since each has an
// Electron and a folder of its own, and a start is mostly a wait; a layer without a name takes this from its suite.
describe.skipIf(Option.isNone(electronPath()))(
  'the room round every text and button in Electron',
  {
    concurrent: true,
  },
  () => {
    // The live clock, so that a build or a program that hangs is ended.
    layer(LauncherBuild.layer.pipe(Layer.provideMerge(NodeServices.layer)), {
      excludeTestServices: true,
      timeout: BUILD_TIMEOUT,
    })((it) => {
      it.effect.each(MEASURED_SCREENS)(
        'is there for $name at every size of the window',
        (screen) => {
          return Effect.gen(function* () {
            const crowded = yield* crowdedAtSizes(screen);

            assert.deepStrictEqual(crowded, ROOMY);
          });
        },
        RUN_TIMEOUT,
      );
    });
  },
);
