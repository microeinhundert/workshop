import { Array, Config, Duration, Effect, Function, Option, Record, Struct, Tuple } from 'effect';
import { _electron, type ElectronApplication, type Page } from 'playwright';

import { electronPath } from '#tests/helpers/electron.ts';
import type { FilledField } from '#tests/helpers/filled-fields.ts';
import { quitInElectron } from '#tests/helpers/in-electron.ts';
import type { PressedButton } from '#tests/helpers/measured-screen.ts';

/**
 * The variables by which a program on Linux finds the screen it opens its window on; a Mac has none of them.
 */
const DISPLAY_VARIABLES = ['DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR'];

/**
 * The variables of the screen that are set here.
 */
const displayVariables = Effect.map(
  Effect.forEach(
    DISPLAY_VARIABLES,
    (name) => {
      return Effect.map(
        Config.option(Config.String(name)),
        Option.map((value) => {
          return Tuple.make(name, value);
        }),
      );
    },
    {
      concurrency: 1,
    },
  ),
  (variables) => {
    return Record.fromEntries(Array.getSomes(variables));
  },
);

/**
 * Opens the Launcher of the build with these variables and those of the screen as its whole
 * environment, and closes it with the scope where the test has not: gives the Launcher and its page.
 */
export const openedLauncher = Effect.fnUntraced(function* (build: string, env: { readonly [name: string]: string }) {
  const display = yield* displayVariables;
  const executablePath = yield* Effect.fromOption(electronPath());

  const application = yield* Effect.acquireRelease(
    Effect.promise(() => {
      return _electron.launch({
        args: [`${build}/server/index.js`],
        env: Struct.assign(display, env),
        executablePath,
      });
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.close();
      });
    },
  );

  const page = yield* Effect.promise(() => {
    return application.firstWindow();
  });

  return {
    application,
    page,
  };
});

/**
 * How long a screen may take to show. Where every suite of the repository runs at once, a
 * download, its unpacking and the start of the Stage take several times as long as alone.
 */
const SCREEN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * Waits until the page shows the screen with the title.
 */
export const screenShown = (page: Page, name: string) => {
  return Effect.promise(() => {
    return page
      .getByRole('heading', {
        name,
      })
      .waitFor({
        timeout: SCREEN_TIMEOUT,
      });
  });
};

/**
 * Where the title of the screen stands, in pixels from the window's upper edge.
 */
export const titleTop = (page: Page) => {
  return Effect.promise(() => {
    return page.getByRole('heading').evaluate((title) => {
      return title.getBoundingClientRect().top;
    });
  });
};

/**
 * Presses the button, or the switch, with the words.
 */
export const pressed = (page: Page, name: string, role: 'button' | 'switch' = 'button') => {
  return Effect.promise(() => {
    return page
      .getByRole(role, {
        name,
      })
      .click();
  });
};

/**
 * Types the text into the field with the label.
 */
export const typed = (page: Page, { label, text }: FilledField) => {
  return Effect.promise(() => {
    return page.getByLabel(label).pressSequentially(text);
  });
};

/**
 * Takes a step on the way to a screen, as a person would, and waits for the words it leads to.
 */
export const stepped = Effect.fnUntraced(function* (page: Page, { button, fills = [], role = 'button', shown }: PressedButton) {
  yield* Effect.forEach(
    fills,
    (field) => {
      return typed(page, field);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
  yield* pressed(page, button, role);
  yield* Effect.promise(() => {
    return page.getByText(shown).first().waitFor();
  });
});

/**
 * Starts the ready Stage and answers its warning, after which the page asks who is on stage.
 */
export const stageStarted = Effect.fnUntraced(function* (page: Page) {
  yield* screenShown(page, 'The Stage is ready');
  yield* pressed(page, 'Start the Stage');
  yield* screenShown(page, 'This Show has flashing lights');
  yield* pressed(page, 'Use softened flashes');
  yield* screenShown(page, 'Who is on stage?');
});

/**
 * Starts the Show and skips its Opening, after which the Show plays.
 */
export const showPlayed = Effect.fnUntraced(function* (page: Page) {
  yield* pressed(page, 'Start the Show');
  yield* screenShown(page, 'Opening playing');
  yield* pressed(page, 'Skip');
  yield* screenShown(page, 'The Show is playing');
});

/**
 * The timeline of the Show.
 */
export const timelineOf = (page: Page) => {
  return page.getByRole('slider', {
    name: 'Moment of the Show',
  });
};

/**
 * Moves the paused Show to its end from the keyboard, and loads the page again once that is answered, which then shows
 * what the Stage was told and not what the page still held. A page that loads again breaks off a command under way.
 */
export const soughtToEnd = Effect.fnUntraced(function* (page: Page) {
  const timeline = timelineOf(page);
  const atEnd = timeline.and(page.locator('[aria-valuetext="1:30 of 1:30"]'));

  yield* Effect.promise(() => {
    return Promise.all([page.waitForResponse(/\/show\/transport/u), timeline.press('End')]);
  });
  yield* Effect.promise(() => {
    return page.reload();
  });
  yield* Effect.promise(() => {
    return atEnd.waitFor();
  });
});

/**
 * Waits until the Launcher's process has ended: gives its exit code.
 */
const processEnded = (application: ElectronApplication) => {
  return Effect.callback<null | number>((resume) => {
    application.process().once('exit', (code) => {
      resume(Effect.succeed(code));
    });
  });
};

/**
 * Asks the Launcher for something that ends it, and waits until its process has ended: gives its exit code.
 */
export const endedBy = Effect.fnUntraced(function* (application: ElectronApplication, ask: () => Promise<void>) {
  // The Launcher may be gone before it answers, which then fails: its exit code says how it went.
  const asked = Effect.tryPromise({
    catch: Function.constVoid,
    try: ask,
  }).pipe(Effect.ignore);

  const [exitCode] = yield* Effect.all([processEnded(application), asked], {
    concurrency: 'unbounded',
  });

  return exitCode;
});

/**
 * Quits the Launcher as its menu does, and waits until its process has ended: gives its exit code.
 */
export const quit = (application: ElectronApplication) => {
  return endedBy(application, () => {
    return application.evaluate(quitInElectron);
  });
};
