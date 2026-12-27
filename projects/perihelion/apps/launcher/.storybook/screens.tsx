import { Array, Cause, Effect, Function, Number, Option, pipe, Predicate, Result, String } from 'effect';
import { expect, spyOn, userEvent, within } from 'storybook/test';

import { HeldLauncher, SCREEN_NAMES, screenOf } from '#.storybook/held-launcher.tsx';
import { OPENING_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import type { PressedButton } from '#tests/helpers/measured-screens.ts';

/**
 * What a story of a screen shows: the screen, by its name in the list the test of the layout measures.
 */
interface ScreenArgs {
  readonly screen: string;
}

/**
 * What the steps of such a story are given.
 */
interface ScreenContext {
  readonly args: ScreenArgs;
  readonly canvasElement: HTMLElement;
}

/**
 * The longest a screen takes to come, in milliseconds. A light that rises or passes goes on for longer.
 */
const LONGEST_ENTRANCE = 2000;

/**
 * How near anything that is read may come to the edge of the window, in pixels.
 */
const LEAST_MARGIN = 25;

/**
 * Waits until everything that comes with a screen is there, so that nothing is looked at while it is half dark.
 */
const settled = async ({ ownerDocument }: HTMLElement) => {
  const entrances = Array.filter(ownerDocument.getAnimations(), ({ effect }) => {
    const end = effect?.getComputedTiming().endTime;

    return Predicate.isNumber(end) && end < LONGEST_ENTRANCE;
  });

  await Promise.allSettled(
    Array.map(entrances, ({ finished }) => {
      return finished;
    }),
  );
};

/**
 * Presses a button, and waits for the words it leads to.
 */
const press = async (canvasElement: HTMLElement, { button, shown }: PressedButton) => {
  const canvas = within(canvasElement);

  const found = await canvas.findByRole('button', {
    name: button,
  });

  await userEvent.click(found);
  await canvas.findByText(shown, {
    exact: false,
  });
};

/**
 * Presses what leads to the screen, as a person would.
 */
const pressThrough = async ({ args: { screen }, canvasElement }: ScreenContext) => {
  await Effect.runPromise(
    Effect.forEach(
      screenOf(screen).presses,
      (step) => {
        return Effect.tryPromise({
          catch: Cause.die,
          try: () => {
            return press(canvasElement, step);
          },
        }).pipe(Effect.catch(Effect.failCause));
      },
      {
        concurrency: 1,
        discard: true,
      },
    ),
  );
  await settled(canvasElement);
};

/**
 * Presses a button once a screen is there, for one no list of held screens can have.
 */
export const pressing = (step: PressedButton) => {
  return async ({ canvasElement }: ScreenContext) => {
    await press(canvasElement, step);
    await settled(canvasElement);
  };
};

/**
 * What every story of a screen has: the window the Launcher opens with, the presses that lead there, and a clock that
 * stands still, so that a playing Show stays at its moment.
 */
export const SCREEN_META = {
  argTypes: {
    screen: {
      options: SCREEN_NAMES,
    },
  },
  beforeEach: () => {
    spyOn(performance, 'now').mockReturnValue(performance.now());
  },
  globals: OPENING_WINDOW.globals,
  parameters: WINDOW_PARAMETERS,
  play: pressThrough,
  render: ({ screen }: ScreenArgs) => {
    return <HeldLauncher key={screen} screen={screen} />;
  },
};

/**
 * How far something is inside of something else, on the side where it is nearest to its edge.
 */
const roomIn = (outer: DOMRect, inner: DOMRect): number => {
  return Number.ReducerMin.combineAll([inner.left - outer.left, outer.right - inner.right, inner.top - outer.top, outer.bottom - inner.bottom]);
};

/**
 * The room a button is made with on each side of its words, in pixels.
 */
const paddingOf = (button: Element): number => {
  return pipe(getComputedStyle(button).paddingInlineStart, String.replace('px', ''), Number.parse, Option.getOrThrow);
};

/**
 * Whether the words of a button have less room beside them than it is made with.
 */
const isSqueezed = (button: Element): boolean => {
  const words = document.createRange();

  words.selectNodeContents(button);

  const { left, right } = words.getBoundingClientRect();
  const edges = button.getBoundingClientRect();

  return Number.min(left - edges.left, edges.right - right) < paddingOf(button) - 0.5;
};

/**
 * Whether something that is read comes near to the edge of the window, or stands out of it.
 */
const isOutside = (element: Element): boolean => {
  return roomIn(new DOMRect(0, 0, innerWidth, innerHeight), element.getBoundingClientRect()) < LEAST_MARGIN;
};

/**
 * The words of what is found on the screen that is so.
 */
const wordsWhere = (canvasElement: HTMLElement, selector: string, isSo: Predicate.Predicate<Element>): readonly (null | string)[] => {
  return pipe(
    canvasElement.querySelectorAll(`.window-screen ${selector}`),
    Array.fromIterable,
    Array.filterMap((element) => {
      return pipe(
        Result.liftPredicate(element, isSo, Function.constVoid),
        Result.map(({ textContent }) => {
          return textContent;
        }),
      );
    }),
  );
};

/**
 * Everything that is read is inside the window, and the words of a button have the room beside them that it is made
 * with. How far one thing is from another, the test of the layout measures in the app itself.
 */
export const fits = async ({ canvasElement }: Pick<ScreenContext, 'canvasElement'>) => {
  await settled(canvasElement);
  await expect(wordsWhere(canvasElement, ':is(.title, .line, .lead, .button)', isOutside)).toStrictEqual([]);
  await expect(wordsWhere(canvasElement, '.button:not([data-look="quiet"])', isSqueezed)).toStrictEqual([]);
};
