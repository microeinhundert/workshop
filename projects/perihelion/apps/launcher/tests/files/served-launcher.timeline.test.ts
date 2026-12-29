import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';
import type { Page } from 'playwright';

import { momentInPage, nowInPage, stepInPage } from '#tests/helpers/in-served-page.ts';
import { pressed, screenShown, timelineOf } from '#tests/helpers/opened-launcher.ts';
import { servedLauncher } from '#tests/helpers/served-launcher.ts';

/**
 * How long the build, the browser and the whole run may take together on a loaded machine.
 */
const RUN_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * How long a request that should not come is waited for.
 */
const SILENCE = Duration.millis(800);

/**
 * How long a key that is held down takes to repeat.
 */
const REPEAT = Duration.millis(60);

/**
 * Starts the ready Stage, answers its warning, and pauses its Show, so that nothing but a hand moves the timeline.
 */
const paused = Effect.fnUntraced(function* (page: Page) {
  yield* screenShown(page, 'The Stage is ready');
  yield* pressed(page, 'Start the Stage');
  yield* screenShown(page, 'This Show has flashing lights');
  yield* pressed(page, 'Play with softened flashes');
  yield* screenShown(page, 'The Show is playing');
  yield* pressed(page, 'Pause');
  yield* screenShown(page, 'The Show is paused');
});

/**
 * Presses the pointer on the timeline and moves it on, to these parts of it.
 */
const heldAt = Effect.fnUntraced(function* (page: Page, from: number, to: number) {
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
    return page.mouse.move(frame.x + frame.width * to, height, {
      steps: 5,
    });
  });
});

/**
 * Lets the pointer go.
 */
const letGo = (page: Page) => {
  return Effect.promise(() => {
    return page.mouse.up();
  });
};

/**
 * Holds a key down for as long as it takes to repeat a few times, and lets it go.
 */
const keyHeld = Effect.fnUntraced(function* (page: Page, key: string) {
  yield* Effect.promise(() => {
    return timelineOf(page).focus();
  });
  yield* Effect.forEach(
    ['the press', 'a repeat', 'another repeat'],
    () => {
      return Effect.promise(() => {
        return page.keyboard.down(key);
      }).pipe(Effect.andThen(Effect.sleep(REPEAT)));
    },
    {
      concurrency: 1,
    },
  );
  yield* Effect.promise(() => {
    return page.keyboard.up(key);
  });
});

/**
 * Holds a key down together with Shift, which the library leaves to the browser.
 */
const keyHeldWithShift = Effect.fnUntraced(function* (page: Page, key: string) {
  yield* Effect.promise(() => {
    return page.keyboard.down('Shift');
  });
  yield* keyHeld(page, key);
  yield* Effect.promise(() => {
    return page.keyboard.up('Shift');
  });
});

/**
 * Moves the timeline to these moments in quick steps, as a screen reader does, which presses no key.
 */
const stepped = (page: Page, ...moments: readonly number[]) => {
  return Effect.promise(() => {
    return timelineOf(page).evaluate(stepInPage, moments);
  });
};

/**
 * Stops the clock of the page, so that nothing it waits for comes
 * until the test lets time pass, however slow the machine is.
 */
const clockStopped = Effect.fnUntraced(function* (page: Page) {
  yield* Effect.promise(() => {
    return page.clock.install();
  });

  const now = yield* Effect.promise(() => {
    return page.evaluate(nowInPage);
  });

  yield* Effect.promise(() => {
    return page.clock.pauseAt(now + 1000);
  });
});

/**
 * Lets as much time pass on the stopped clock of the page as any pause
 * of it takes, and then waits for a request that should not come.
 */
const passed = (page: Page) => {
  return Effect.promise(() => {
    return page.clock.runFor(Duration.toMillis(SILENCE));
  }).pipe(Effect.andThen(Effect.sleep(SILENCE)));
};

/**
 * Closes the Stage without the pointer, which holds the timeline, once the button takes a press again.
 */
const closed = Effect.fnUntraced(function* (page: Page) {
  yield* Effect.promise(() => {
    return page
      .getByRole('button', {
        disabled: false,
        name: 'Close the Stage',
      })
      .dispatchEvent('click');
  });
  yield* screenShown(page, 'The Stage is ready');
});

// The live clock, so that a build or a program that hangs is ended.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('the timeline of the Launcher in a browser', (it) => {
  it.effect(
    'asks the Stage once each time it is let go of, and not at all once the Stage has closed',
    () => {
      return Effect.gen(function* () {
        const { asked, page } = yield* servedLauncher({});

        yield* pressed(page, 'No, send nothing');
        yield* paused(page);
        yield* asked;

        yield* heldAt(page, 0.2, 0.6);
        yield* Effect.sleep(SILENCE);

        const whileHeld = yield* asked;

        assert.strictEqual(whileHeld, 0, 'the Stage was asked while the pointer held the timeline');

        yield* letGo(page);
        yield* Effect.sleep(SILENCE);

        const afterDrag = yield* asked;

        assert.strictEqual(afterDrag, 1);

        yield* keyHeld(page, 'ArrowRight');
        yield* Effect.sleep(SILENCE);

        const afterKey = yield* asked;

        assert.strictEqual(afterKey, 1);

        yield* keyHeldWithShift(page, 'PageDown');
        yield* Effect.sleep(SILENCE);

        const afterShift = yield* asked;

        assert.strictEqual(afterShift, 1);

        yield* heldAt(page, 0.6, 0.9);
        yield* closed(page);
        yield* letGo(page);
        yield* Effect.sleep(SILENCE);

        const afterClose = yield* asked;

        assert.strictEqual(afterClose, 0, 'the Stage was asked after it had closed');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect(
    'asks the Stage once for quick steps of a screen reader, and not at all once the Stage has closed',
    () => {
      return Effect.gen(function* () {
        const { asked, page } = yield* servedLauncher({});

        yield* pressed(page, 'No, send nothing');
        yield* paused(page);
        yield* asked;
        yield* clockStopped(page);

        yield* stepped(page, 40, 41, 42);
        yield* passed(page);

        const afterSteps = yield* asked;

        assert.strictEqual(afterSteps, 1);

        yield* stepped(page, 50);
        yield* closed(page);
        yield* passed(page);

        const afterClose = yield* asked;

        assert.strictEqual(afterClose, 0, 'the Stage was asked after it was told to close');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect(
    'moves the Show to a step that still waits as another page takes the place of the timeline',
    () => {
      return Effect.gen(function* () {
        const { asked, page } = yield* servedLauncher({});

        yield* pressed(page, 'No, send nothing');
        yield* paused(page);
        yield* pressed(page, 'Play');
        yield* screenShown(page, 'The Show is playing');
        yield* Effect.sleep(SILENCE);
        yield* asked;
        yield* clockStopped(page);

        yield* stepped(page, 40);
        yield* pressed(page, 'Reports are off');
        yield* screenShown(page, 'Reports are off');
        yield* passed(page);

        const afterStep = yield* asked;

        assert.strictEqual(afterStep, 1);

        yield* pressed(page, 'Close');
        yield* screenShown(page, 'The Show is playing');
        yield* passed(page);

        const moment = yield* Effect.promise(() => {
          return timelineOf(page).evaluate(momentInPage);
        });

        assert.isAbove(moment, 40, 'the timeline stands still');
      });
    },
    RUN_TIMEOUT,
  );

  it.effect(
    'asks the Stage once for a knob that is dragged with a key held that changes what others do',
    () => {
      return Effect.gen(function* () {
        const { asked, page } = yield* servedLauncher({});

        yield* pressed(page, 'No, send nothing');
        yield* paused(page);
        yield* clockStopped(page);

        const counts = yield* Effect.forEach(
          ['Alt', 'Control', 'Meta'],
          Effect.fnUntraced(function* (key) {
            // The knob stands in the middle, and the pointer takes it there.
            yield* stepped(page, 45);
            yield* passed(page);
            yield* asked;

            yield* Effect.promise(() => {
              return page.keyboard.down(key);
            });
            yield* heldAt(page, 0.5, 0.6);
            yield* passed(page);

            const whileHeld = yield* asked;

            yield* letGo(page);
            yield* Effect.promise(() => {
              return page.keyboard.up(key);
            });
            yield* passed(page);

            const afterwards = yield* asked;

            return [key, whileHeld, afterwards];
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(counts, [
          ['Alt', 0, 1],
          ['Control', 0, 1],
          ['Meta', 0, 1],
        ]);
      });
    },
    RUN_TIMEOUT,
  );
});
