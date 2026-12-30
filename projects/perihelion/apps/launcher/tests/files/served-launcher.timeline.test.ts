import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Number } from 'effect';
import type { Page } from 'playwright';

import { askedAtLast, askedInSilence, askedMovesOf, WAIT_LIMIT, waitedFor } from '#tests/helpers/asked-moves.ts';
import { momentInPage, nowInPage, stepInPage } from '#tests/helpers/in-served-page.ts';
import { pressed, screenShown, showPlayed, stageStarted, timelineOf } from '#tests/helpers/opened-launcher.ts';
import { servedLauncher } from '#tests/helpers/served-launcher.ts';

/**
 * How long the build, the browser and the whole run may take together on a loaded machine.
 */
const RUN_LIMIT = Duration.minutes(2);

/**
 * How long a step of the timeline waits for the next one at most, on the clock of the page.
 */
const STEP_PAUSE = Duration.seconds(1);

/**
 * How long a key that is held down takes to repeat.
 */
const REPEAT = Duration.millis(60);

/**
 * Opens the Launcher, starts the ready Stage, answers its warning, skips the Opening and pauses
 * the Show, so that nothing but a hand moves the timeline. What that asked the Stage is answered and not counted.
 */
const pausedLauncher = Effect.gen(function* () {
  const { page } = yield* servedLauncher({});
  const moves = askedMovesOf(page);

  page.setDefaultTimeout(Duration.toMillis(WAIT_LIMIT));

  yield* pressed(page, 'No, send nothing');
  yield* stageStarted(page);
  yield* showPlayed(page);
  yield* pressed(page, 'Pause');
  yield* screenShown(page, 'The Show is paused');
  yield* askedAtLast(moves);

  return {
    moves,
    page,
  };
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

  // The clock runs on until it is stopped, and stops at no moment that has passed: no test lasts until this one.
  yield* Effect.promise(() => {
    return page.clock.pauseAt(now + Duration.toMillis(RUN_LIMIT));
  });
});

/**
 * Lets as much time pass on the stopped clock of the page as any pause of it takes.
 */
const passed = (page: Page) => {
  return Effect.promise(() => {
    return page.clock.runFor(Duration.toMillis(STEP_PAUSE));
  });
};

/**
 * Waits until the timeline has gone on from a moment, which it does once the Stage has answered and told of its Show.
 */
const goneOnFrom = (page: Page, moment: number) => {
  const now = Effect.promise(() => {
    return timelineOf(page).evaluate(momentInPage);
  });

  return waitedFor(`the timeline going on from ${moment}`, now, Number.isGreaterThan(moment));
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
        const { moves, page } = yield* pausedLauncher;

        yield* heldAt(page, 0.2, 0.6);

        const whileHeld = yield* askedInSilence(moves);

        assert.strictEqual(whileHeld, 0, 'the Stage was asked while the pointer held the timeline');

        yield* letGo(page);

        const afterDrag = yield* askedAtLast(moves);

        assert.strictEqual(afterDrag, 1);

        yield* keyHeld(page, 'ArrowRight');

        const afterKey = yield* askedAtLast(moves);

        assert.strictEqual(afterKey, 1);

        yield* keyHeldWithShift(page, 'PageDown');

        const afterShift = yield* askedAtLast(moves);

        assert.strictEqual(afterShift, 1);

        yield* heldAt(page, 0.6, 0.9);
        yield* closed(page);
        yield* letGo(page);

        const afterClose = yield* askedInSilence(moves);

        assert.strictEqual(afterClose, 0, 'the Stage was asked after it had closed');
      });
    },
    Duration.toMillis(RUN_LIMIT),
  );

  it.effect(
    'asks the Stage once for quick steps of a screen reader, and not at all once the Stage has closed',
    () => {
      return Effect.gen(function* () {
        const { moves, page } = yield* pausedLauncher;

        yield* clockStopped(page);

        yield* stepped(page, 40, 41, 42);
        yield* passed(page);

        const afterSteps = yield* askedAtLast(moves);

        assert.strictEqual(afterSteps, 1);

        yield* stepped(page, 50);
        yield* closed(page);
        yield* passed(page);

        const afterClose = yield* askedInSilence(moves);

        assert.strictEqual(afterClose, 0, 'the Stage was asked after it was told to close');
      });
    },
    Duration.toMillis(RUN_LIMIT),
  );

  it.effect(
    'moves the Show to a step that still waits as another page takes the place of the timeline',
    () => {
      return Effect.gen(function* () {
        const { moves, page } = yield* pausedLauncher;

        yield* pressed(page, 'Play');
        yield* screenShown(page, 'The Show is playing');
        yield* askedAtLast(moves);
        yield* clockStopped(page);

        // So far on that the Show does not come there by itself while the test runs.
        yield* stepped(page, 60);
        yield* pressed(page, 'Reports are off');
        yield* screenShown(page, 'Reports are off');
        yield* passed(page);

        const afterStep = yield* askedAtLast(moves);

        assert.strictEqual(afterStep, 1);

        yield* pressed(page, 'Close');
        yield* screenShown(page, 'The Show is playing');
        yield* goneOnFrom(page, 60);
      });
    },
    Duration.toMillis(RUN_LIMIT),
  );

  it.effect(
    'asks the Stage once for a knob that is dragged with a key held that changes what others do',
    () => {
      return Effect.gen(function* () {
        const { moves, page } = yield* pausedLauncher;

        yield* clockStopped(page);

        const counts = yield* Effect.forEach(
          ['Alt', 'Control', 'Meta'],
          Effect.fnUntraced(function* (key) {
            // The knob stands in the middle, and the pointer takes it there.
            yield* stepped(page, 45);
            yield* passed(page);
            yield* askedAtLast(moves);

            yield* Effect.promise(() => {
              return page.keyboard.down(key);
            });
            yield* heldAt(page, 0.5, 0.6);
            yield* passed(page);

            const whileHeld = yield* askedInSilence(moves);

            yield* letGo(page);
            yield* Effect.promise(() => {
              return page.keyboard.up(key);
            });
            yield* passed(page);

            const afterwards = yield* askedAtLast(moves);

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
    Duration.toMillis(RUN_LIMIT),
  );
});
