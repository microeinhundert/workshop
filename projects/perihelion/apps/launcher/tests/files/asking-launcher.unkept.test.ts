import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Option } from 'effect';
import type { Page } from 'playwright';

import { openedAsking, reportingTo } from '#tests/helpers/asking-launcher.ts';
import { electronPath } from '#tests/helpers/electron.ts';
import { type HeldStateMaker, PLAYING, READY, WARNING } from '#tests/helpers/held-screens.ts';
import { refuseAgainInPage } from '#tests/helpers/in-electron.ts';
import { pressed, screenShown } from '#tests/helpers/opened-launcher.ts';

/**
 * How long the build, Electron's start, the whole run and its end may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * A screen the settings are opened over: its name, its title, the buttons that lead from it to a yes, and the state the
 * stand-in is held in.
 */
interface OpenedOver {
  readonly name: string;
  readonly state: HeldStateMaker;
  readonly title: string;
  readonly toYes: readonly string[];
}

/**
 * The screens nobody may lose the message over: the one that waits, the warning and a Show.
 */
const OPENED_OVER: readonly OpenedOver[] = [
  {
    name: 'a ready Stage',
    state: READY,
    title: 'The Stage is ready',
    toYes: ['Yes, send reports'],
  },
  {
    name: 'the warning of flashing light',
    state: WARNING,
    title: 'This Show has flashing lights',
    toYes: ['Reports are off', 'Yes, send reports'],
  },
  {
    name: 'a playing Show',
    state: PLAYING,
    title: 'The Show is playing',
    toYes: ['Reports are off', 'Yes, send reports'],
  },
];

/**
 * Presses one button after the other.
 */
const pressedAll = (page: Page, names: readonly string[]) => {
  return Effect.forEach(
    names,
    (name) => {
      return pressed(page, name);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Puts something in the place of the kept answer that can be neither written over nor removed.
 */
const blocked = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(file);
  yield* fileSystem.makeDirectory(`${file}/in-the-way`, {
    recursive: true,
  });
});

/**
 * Waits until the page about reports says that the no is not kept, and offers it once more.
 */
const refusedNo = Effect.fnUntraced(function* (page: Page) {
  yield* screenShown(page, 'Reports are off');
  yield* Effect.promise(() => {
    return page.getByRole('status').getByText('Your choice could not be saved.').waitFor();
  });
  yield* Effect.promise(() => {
    return page
      .getByRole('button', {
        name: 'Turn them off',
      })
      .waitFor();
  });
});

// Skipped as a whole where no Electron runs.
describe.skipIf(Option.isNone(electronPath()))('a no that cannot be kept in Electron', () => {
  // The live clock, so that a build or a program that hangs is ended.
  layer(NodeServices.layer, {
    excludeTestServices: true,
  })((it) => {
    it.effect.each(OPENED_OVER)(
      'is said and offered again over $name whenever the settings are opened, and after each try, until it is kept',
      ({ state, title, toYes }) => {
        return Effect.gen(function* () {
          const { choice, fileSystem, folder, page } = yield* openedAsking(Option.some(state()), reportingTo);
          const file = `${folder}/reports.json`;

          yield* pressedAll(page, toYes);
          yield* pressed(page, 'Reports are on');
          yield* blocked(file);
          yield* pressed(page, 'Turn them off');
          yield* refusedNo(page);
          yield* pressed(page, 'Close');
          yield* screenShown(page, title);
          yield* pressed(page, 'Reports are off');
          yield* refusedNo(page);

          const tones = yield* Effect.promise(() => {
            return page
              .getByRole('button', {
                name: 'Turn them off',
              })
              .evaluate(refuseAgainInPage);
          });

          assert.deepStrictEqual(tones, ['plain', 'alert']);

          yield* fileSystem.remove(file, {
            recursive: true,
          });
          yield* pressed(page, 'Turn them off');
          yield* screenShown(page, title);

          const kept = yield* choice;

          assert.include(kept, 'false');
        });
      },
      RUN_TIMEOUT,
    );

    it.effect(
      'gives way to a refused start, and is said again once the settings are opened anew',
      () => {
        return Effect.gen(function* () {
          const { fileSystem, folder, page } = yield* openedAsking(Option.some(READY()), reportingTo);

          yield* fileSystem.makeDirectory(`${folder}/reports.json/in-the-way`, {
            recursive: true,
          });
          yield* pressed(page, 'No, send nothing');
          yield* refusedNo(page);
          yield* pressed(page, 'Start the Stage');
          yield* Effect.promise(() => {
            return page.getByRole('status').getByText('The Stage is no longer on this computer.').waitFor();
          });
          yield* pressed(page, 'Close');
          yield* screenShown(page, 'The Stage is ready');
          yield* pressed(page, 'Reports are off');
          yield* refusedNo(page);
        });
      },
      RUN_TIMEOUT,
    );
  });
});
