import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, FileSystem, MutableRef, Option, Path, pipe, String } from 'effect';
import type { Page } from 'playwright';

import { electronPath } from '#tests/helpers/electron.ts';
import { sendInPage } from '#tests/helpers/in-electron.ts';
import { openedLauncher, pressed, screenShown, stageStarted } from '#tests/helpers/opened-launcher.ts';
import { builtLauncher } from '#tests/helpers/served-builds.ts';

/**
 * How long the build, Electron's start, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * A command to the Show, in the address it is sent to.
 */
const SHOW_COMMAND = /\/show\/[a-z-]+/u;

/**
 * Opens the Launcher on the page before the Show, of which its Stage tells only once `begin` was run.
 */
const askedLauncher = Effect.gen(function* () {
  const build = yield* builtLauncher('tests/stand-in');
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const file = path.join(folder, 'show');

  const { page } = yield* openedLauncher(build, {
    STAND_IN_SHOW_FILE: file,
  });

  yield* stageStarted(page);

  return {
    begin: fileSystem.writeFileString(file, ''),
    page,
  };
});

/**
 * Notes from now on which commands the page sends to the Show.
 */
const commandsSent = (page: Page) => {
  return Effect.sync(() => {
    const commands = MutableRef.make<readonly string[]>([]);

    page.on('request', (request) => {
      const command = pipe(request.url(), String.match(SHOW_COMMAND), Option.flatMap(Array.head));

      MutableRef.update(commands, Array.appendAll(Option.toArray(command)));
    });

    return commands;
  });
};

/**
 * Presses Enter once.
 */
const entered = (page: Page) => {
  return Effect.promise(() => {
    return page.keyboard.press('Enter');
  });
};

/**
 * Holds Enter down until it has repeated a few times.
 */
const enterHeld = (page: Page) => {
  return Effect.promise(() => {
    return page.keyboard.down('Enter');
  }).pipe(
    Effect.replicateEffect(5, {
      concurrency: 1,
      discard: true,
    }),
  );
};

/**
 * Lets go of Enter. A button takes its press only then, however long the key was held.
 */
const enterLetGo = (page: Page) => {
  return Effect.promise(() => {
    return page.keyboard.up('Enter');
  });
};

/**
 * Waits until the button with the words takes a press, which it does not while a command is under way.
 */
const buttonReady = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('button', {
        name,
      })
      .click({
        trial: true,
      });
  });
};

/**
 * Takes the keyboard to the button with the words, once it takes a press.
 */
const buttonFocused = Effect.fnUntraced(function* (page: Page, name: string) {
  yield* buttonReady(page, name);
  yield* Effect.promise(() => {
    return page
      .getByRole('button', {
        name,
      })
      .focus();
  });
});

/**
 * Takes the keyboard to the field for the artist.
 */
const artistFocused = (page: Page) => {
  return Effect.promise(() => {
    return page.getByLabel('Artist').focus();
  });
};

/**
 * The words of what has the keyboard.
 */
const focusedWords = (page: Page) => {
  return Effect.promise(() => {
    return page.evaluate(() => {
      return document.activeElement?.textContent;
    });
  });
};

/**
 * Starts the Show and takes the keyboard to "Skip" while its Opening plays.
 */
const skipFocused = Effect.gen(function* () {
  const { begin, page } = yield* askedLauncher;

  yield* begin;
  yield* pressed(page, 'Start the Show');
  yield* screenShown(page, 'Opening playing');
  yield* buttonFocused(page, 'Skip');

  return page;
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the keyboard in the opened Launcher', (it) => {
  it.effect.skipIf(Option.isNone(electronPath()))(
    'starts the Show once, though Enter is pressed again after the answer and before the Stage tells of the Opening',
    () => {
      return Effect.gen(function* () {
        const { begin, page } = yield* askedLauncher;
        const commands = yield* commandsSent(page);

        yield* artistFocused(page);
        yield* Effect.promise(() => {
          return Promise.all([page.waitForResponse(SHOW_COMMAND), page.keyboard.press('Enter')]);
        });
        // "Close the Stage" takes a press again once the page has the answer, where "Start the Show" does not.
        yield* buttonReady(page, 'Close the Stage');
        yield* entered(page);
        yield* begin;
        yield* screenShown(page, 'Opening playing');

        assert.deepStrictEqual(MutableRef.get(commands), ['/show/start']);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'says so where the Stage took the start and tells of no Show, and starts it once more on Enter',
    () => {
      return Effect.gen(function* () {
        const { begin, page } = yield* askedLauncher;
        const commands = yield* commandsSent(page);

        yield* artistFocused(page);
        yield* entered(page);
        yield* Effect.promise(() => {
          return page.getByRole('status').getByText('The Stage hasn’t started the Show.').waitFor();
        });
        yield* entered(page);
        yield* begin;
        yield* screenShown(page, 'Opening playing');

        assert.deepStrictEqual(MutableRef.get(commands), ['/show/start', '/show/start']);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'takes an Enter that is held down for one press, in a field and on a button',
    () => {
      return Effect.gen(function* () {
        const { begin, page } = yield* askedLauncher;
        const commands = yield* commandsSent(page);

        yield* artistFocused(page);
        yield* enterHeld(page);
        yield* buttonReady(page, 'Close the Stage');
        yield* enterHeld(page);
        yield* begin;
        yield* screenShown(page, 'Opening playing');
        yield* enterLetGo(page);
        yield* buttonFocused(page, 'Skip');
        yield* enterHeld(page);
        yield* enterLetGo(page);
        yield* screenShown(page, 'The Show is playing');
        yield* buttonReady(page, 'Pause');

        const words = yield* focusedWords(page);

        yield* enterHeld(page);
        yield* enterLetGo(page);
        yield* screenShown(page, 'The Show is paused');

        assert.strictEqual(words, 'Pause');
        assert.deepStrictEqual(MutableRef.get(commands), ['/show/start', '/show/skip-opening', '/show/transport']);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'stays on the button that pauses the Show and plays it on, from the skip on',
    () => {
      return Effect.gen(function* () {
        const page = yield* skipFocused;

        yield* entered(page);
        yield* screenShown(page, 'The Show is playing');
        yield* buttonReady(page, 'Pause');

        const skipped = yield* focusedWords(page);

        yield* entered(page);
        yield* screenShown(page, 'The Show is paused');
        yield* buttonReady(page, 'Play');

        const paused = yield* focusedWords(page);

        yield* entered(page);
        yield* screenShown(page, 'The Show is playing');

        const played = yield* focusedWords(page);

        assert.deepStrictEqual([skipped, paused, played], ['Pause', 'Play', 'Pause']);
      });
    },
    RUN_TIMEOUT,
  );

  it.effect.skipIf(Option.isNone(electronPath()))(
    'goes from "Skip" to "Pause" where the Opening ends by itself',
    () => {
      return Effect.gen(function* () {
        const page = yield* skipFocused;

        // No button is pressed, so for the page the Opening just ends.
        yield* Effect.promise(() => {
          return page.evaluate(sendInPage, {
            fields: {},
            path: '/show/skip-opening',
          });
        });
        yield* screenShown(page, 'The Show is playing');

        const words = yield* focusedWords(page);

        assert.strictEqual(words, 'Pause');
      });
    },
    RUN_TIMEOUT,
  );
});
