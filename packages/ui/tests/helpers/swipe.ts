import { LookupTable } from '@studio/effect-kit';
import { Array, Duration, Effect } from 'effect';

/**
 * How many moves a swipe takes.
 */
const SWIPE_STEPS = 8;

/**
 * The buttons a mouse holds down in each pointer event of a swipe.
 */
const BUTTONS = LookupTable.make({
  pointerdown: 1,
  pointermove: 1,
  pointerup: 0,
});

/**
 * Sends `target` an event of the primary mouse pointer at its horizontal middle and `clientY` in the viewport.
 */
const send = (target: HTMLElement, type: typeof BUTTONS.keys.Type, clientY: number) => {
  return Effect.sync(() => {
    const box = target.getBoundingClientRect();

    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        buttons: LookupTable.get(BUTTONS, type),
        clientX: box.left + box.width / 2,
        clientY,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    );
  });
};

/**
 * Drags a mouse pointer on `target` from near its top down by `distance`, paced as a hand moves so a gesture reads
 * its speed, and lets it go.
 */
export const swipeDown = Effect.fnUntraced(function* (target: HTMLElement, distance: number) {
  const fromY = target.getBoundingClientRect().top + 20;

  yield* send(target, 'pointerdown', fromY);
  yield* Effect.forEach(
    Array.range(1, SWIPE_STEPS),
    (step) => {
      return Effect.sleep(Duration.millis(30)).pipe(Effect.andThen(send(target, 'pointermove', fromY + (distance * step) / SWIPE_STEPS)));
    },
    {
      concurrency: 1,
    },
  );
  yield* send(target, 'pointerup', fromY + distance);
});
