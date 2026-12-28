import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, MutableRef, Option, String } from 'effect';
import type { Page } from 'playwright';

import { electronPath } from '#tests/helpers/electron.ts';
import { enterTwiceInPage } from '#tests/helpers/entered-twice.ts';
import { openedLauncher, pressed, quit, screenShown, stageStarted, typed } from '#tests/helpers/opened-launcher.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';

/**
 * The folder of the Launcher with stand-ins.
 */
const STAND_IN = 'tests/stand-in';

/**
 * How long the build, Electron's starts, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Presses the button: gives the form the page sends to the path for it.
 */
const formSentBy = Effect.fnUntraced(function* (page: Page, name: string, path: RegExp) {
  const [request] = yield* Effect.all(
    [
      Effect.promise(() => {
        return page.waitForRequest(path);
      }),
      pressed(page, name),
    ],
    {
      concurrency: 'unbounded',
    },
  );

  return request.postData();
});

/**
 * Counts from now on how often the page asks for the Show to start.
 */
const startsAsked = (page: Page) => {
  return Effect.sync(() => {
    const starts = MutableRef.make(0);

    page.on('request', (request) => {
      if (String.includes(request.url(), '/show/start')) {
        MutableRef.increment(starts);
      }
    });

    return starts;
  });
};

/**
 * Whether the Opening's switch is on.
 */
const isOpeningOn = (page: Page) => {
  return Effect.promise(() => {
    return page
      .getByRole('switch', {
        name: 'Opening',
      })
      .isChecked();
  });
};

/**
 * Turns the Opening's switch, and waits until its words say how it is now.
 */
const openingTurnedOff = Effect.fnUntraced(function* (page: Page) {
  yield* pressed(page, 'Opening', 'switch');
  yield* Effect.promise(() => {
    return page
      .getByRole('switch', {
        checked: false,
        name: 'Opening',
      })
      .waitFor();
  });
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the Opening in the opened Launcher', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'names who is on stage, goes on where it was paused, and leaves the Show playing once it is skipped',
    () => {
      return Effect.gen(function* () {
        const build = yield* builtLauncher(STAND_IN);
        const { page } = yield* openedLauncher(build, {});

        yield* stageStarted(page);
        yield* typed(page, {
          label: 'Artist',
          text: 'Sigur Rós',
        });

        const start = yield* formSentBy(page, 'Start the Show', /\/show\/start/u);

        yield* screenShown(page, 'Opening playing');

        const pause = yield* formSentBy(page, 'Pause', /\/show\/transport/u);

        yield* screenShown(page, 'Opening paused');

        const play = yield* formSentBy(page, 'Play', /\/show\/transport/u);

        yield* screenShown(page, 'Opening playing');
        yield* pressed(page, 'Skip');
        yield* screenShown(page, 'The Show is playing');

        assert.strictEqual(start, 'artist=Sigur+R%C3%B3s&hasOpening=true');
        assert.strictEqual(pause, 'isPlaying=false', 'a pause named a moment, which would end the Opening');
        assert.strictEqual(play, 'isPlaying=true', 'going on named a moment, which would end the Opening');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'starts the Show once where Enter is pressed again before it has begun',
    () => {
      return Effect.gen(function* () {
        const build = yield* builtLauncher(STAND_IN);
        const { page } = yield* openedLauncher(build, {});

        yield* stageStarted(page);

        const starts = yield* startsAsked(page);

        yield* Effect.promise(() => {
          return page.getByLabel('Artist').evaluate(enterTwiceInPage);
        });
        yield* screenShown(page, 'Opening playing');

        assert.strictEqual(MutableRef.get(starts), 1);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'says that the Stage did not answer the start, only until the Stage tells of the Opening it plays',
    () => {
      return Effect.gen(function* () {
        const build = yield* builtLauncher(STAND_IN);
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();
        const file = `${folder}/show`;

        const { page } = yield* openedLauncher(build, {
          STAND_IN_LOSES_ANSWER: 'true',
          STAND_IN_SHOW_FILE: file,
        });

        const words = page.getByText('The Stage didn’t answer.');

        yield* stageStarted(page);
        yield* pressed(page, 'Start the Show');
        yield* Effect.promise(() => {
          return words.waitFor();
        });
        yield* fileSystem.writeFileString(file, '');
        yield* screenShown(page, 'Opening playing');

        const left = yield* Effect.promise(() => {
          return words.count();
        });

        assert.strictEqual(left, 0);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'stays off once it is turned off, and the Show begins without it, after the Launcher was closed too',
    () => {
      return Effect.gen(function* () {
        const build = yield* builtLauncher(STAND_IN);
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();

        const variables = {
          STAND_IN_FOLDER: folder,
        };

        const first = yield* openedLauncher(build, variables);

        yield* stageStarted(first.page);

        const wasOn = yield* isOpeningOn(first.page);

        yield* openingTurnedOff(first.page);
        yield* pressed(first.page, 'Start the Show');
        yield* screenShown(first.page, 'The Show is playing');
        yield* quit(first.application);

        const second = yield* openedLauncher(build, variables);

        yield* stageStarted(second.page);

        const isOn = yield* isOpeningOn(second.page);

        assert.isTrue(wasOn);
        assert.isFalse(isOn, 'the choice was forgotten');
      });
    },
    RUN_TIMEOUT,
  );
});
