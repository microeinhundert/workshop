import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem } from 'effect';
import type { Page } from 'playwright';

import { typefacesInPage } from '#tests/helpers/in-electron.ts';
import { writeStyle } from '#tests/helpers/in-served-page.ts';
import { pressed, screenShown, showPlayed, timelineOf } from '#tests/helpers/opened-launcher.ts';
import { isRefusal, servedLauncher } from '#tests/helpers/served-launcher.ts';

/**
 * How long the build, the browser and the whole run may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Loads the page anew, so that it comes from the program with everything the screen has, and waits for the screen.
 */
const loadedAnew = Effect.fnUntraced(function* (page: Page, title: string) {
  yield* Effect.promise(() => {
    return page.reload();
  });
  yield* screenShown(page, title);
});

/**
 * Presses a key.
 */
const keyed = (page: Page, key: string) => {
  return Effect.promise(() => {
    return page.keyboard.press(key);
  });
};

/**
 * Moves the timeline with the pointer from one part of it to another, and lets go.
 */
const dragged = Effect.fnUntraced(function* (page: Page, from: number, to: number) {
  const frame = yield* Effect.promise(() => {
    return timelineOf(page).boundingBox();
  });

  assert.isNotNull(frame);

  const height = frame.y + frame.height / 2;

  yield* Effect.promise(() => {
    return page.mouse.move(frame.x + frame.width * from, height);
  });
  yield* Effect.promise(() => {
    return page.mouse.down();
  });
  yield* Effect.promise(() => {
    return page.mouse.move(frame.x + frame.width * to, height);
  });
  yield* Effect.promise(() => {
    return page.mouse.up();
  });
});

/**
 * Works a download: answers the question that stands before it, and loads the page while the Stage is on its way.
 */
const downloadWorked = Effect.fnUntraced(function* (page: Page, finishFile: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* screenShown(page, 'Tell us what goes wrong?');
  yield* pressed(page, 'No, send nothing');
  yield* screenShown(page, 'Downloading the Stage');
  yield* loadedAnew(page, 'Downloading the Stage');
  yield* fileSystem.writeFileString(finishFile, '');
  yield* screenShown(page, 'The Stage is ready');
});

/**
 * Works a Show with every control it has, by pointer and by keyboard, from its warning over its Opening to its end.
 */
const showWorked = Effect.fnUntraced(function* (page: Page) {
  yield* pressed(page, 'Start the Stage');
  yield* screenShown(page, 'This Show has flashing lights');
  yield* loadedAnew(page, 'This Show has flashing lights');
  yield* pressed(page, 'Use softened flashes');
  yield* screenShown(page, 'Who is on stage?');
  yield* loadedAnew(page, 'Who is on stage?');
  yield* showPlayed(page);
  yield* loadedAnew(page, 'The Show is playing');
  yield* dragged(page, 0.2, 0.6);
  yield* keyed(page, 'ArrowRight');
  yield* pressed(page, 'Pause');
  yield* screenShown(page, 'The Show is paused');
  yield* pressed(page, 'Close the Stage');
  yield* screenShown(page, 'The Stage is ready');
});

/**
 * Opens what there is to know beside the notice, and hides it with Escape.
 */
const noticeWorked = Effect.fnUntraced(function* (page: Page) {
  const details = page.getByRole('group', {
    name: 'Details',
  });

  yield* pressed(page, 'Stage 1.4.0');
  yield* Effect.promise(() => {
    return details.waitFor();
  });
  yield* keyed(page, 'Escape');
  yield* Effect.promise(() => {
    return details.waitFor({
      state: 'hidden',
    });
  });
});

/**
 * Opens the settings of the reports and leaves them with Escape.
 */
const settingsWorked = Effect.fnUntraced(function* (page: Page) {
  yield* pressed(page, 'Reports are off');
  yield* screenShown(page, 'Reports are off');
  yield* loadedAnew(page, 'The Stage is ready');
  yield* pressed(page, 'Reports are off');
  yield* keyed(page, 'Escape');
  yield* screenShown(page, 'The Stage is ready');
});

/**
 * Opens an address the Launcher has no page at, and goes the way back it offers.
 */
const errorWorked = Effect.fnUntraced(function* (page: Page, address: string) {
  yield* Effect.promise(() => {
    return page.goto(`${address}/nowhere`);
  });
  yield* Effect.promise(() => {
    return page
      .getByRole('link', {
        name: 'Show the Launcher again',
      })
      .click();
  });
  yield* screenShown(page, 'The Stage is ready');
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the page of the Launcher in a browser', (it) => {
  it.effect(
    'asks for nothing its policy refuses, as each screen loads and as it is worked with',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const folder = yield* fileSystem.makeTempDirectoryScoped();
        const finishFile = `${folder}/finish`;

        const { address, page, refused } = yield* servedLauncher({
          STAND_IN_FINISH_FILE: finishFile,
        });

        yield* downloadWorked(page, finishFile);
        yield* showWorked(page);
        yield* noticeWorked(page);
        yield* settingsWorked(page);
        yield* errorWorked(page, address);

        const typefaces = yield* Effect.promise(() => {
          return page.evaluate(typefacesInPage);
        });

        assert.deepStrictEqual(typefaces, ['Roboto Flex: loaded']);

        // One style the policy has to refuse, after everything else: were
        // nothing heard of, the page would pass whatever it asked for.
        yield* Effect.promise(() => {
          return Promise.all([page.waitForEvent('console', isRefusal), page.evaluate(writeStyle)]);
        });

        const refusals = yield* refused;

        assert.deepStrictEqual(refusals, ['style-src-elem refused inline at <style>body { color: red }</style>']);
      });
    },
    RUN_TIMEOUT,
  );
});
