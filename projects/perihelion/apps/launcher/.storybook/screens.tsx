import { Array, Cause, Effect, Number, Option, pipe, Predicate, String, Tuple } from 'effect';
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
 * The room a button is made with on each side of its words, in pixels.
 */
const paddingOf = (button: Element): number => {
  return pipe(getComputedStyle(button).paddingInlineStart, String.replace('px', ''), Number.parse, Option.getOrThrow);
};

/**
 * Where the words of something are.
 */
const placeOfWords = (node: Node): DOMRect => {
  const words = document.createRange();

  words.selectNodeContents(node);

  return words.getBoundingClientRect();
};

/**
 * Whether the words of a button have less room beside them than it is made with.
 */
const isSqueezed = (button: HTMLElement): boolean => {
  const words = placeOfWords(button);
  const edges = button.getBoundingClientRect();

  return Number.min(words.left - edges.left, edges.right - words.right) < paddingOf(button) - 0.5;
};

/**
 * Whether words come nearer to the side of the window than its margin, or stand out of it.
 */
const isOutside = (words: Node): boolean => {
  const { bottom, left, right, top } = placeOfWords(words);

  return Number.min(left, innerWidth - right) < LEAST_MARGIN || Number.min(top, innerHeight - bottom) < 0;
};

/**
 * The Launcher's name, which is drawn from margin to margin and is no text to read.
 */
const NAME = 'Perihelion';

/**
 * Whether a piece of text is read: neither empty, nor the name, nor passed over by a screen reader.
 */
const isRead = (node: Node): boolean => {
  const words = String.trim(node.textContent ?? '');

  if (Array.contains(['', NAME], words)) {
    return false;
  }

  return Predicate.isNullish(node.parentElement?.closest('[aria-hidden="true"]'));
};

/**
 * Lets a walk through the page stop at what is read.
 */
const stopWhereRead = (node: Node): number => {
  if (isRead(node)) {
    return NodeFilter.FILTER_ACCEPT;
  }

  return NodeFilter.FILTER_REJECT;
};

/**
 * Every piece of text that a person reads, wherever it stands.
 */
const textsIn = (canvasElement: HTMLElement): readonly Node[] => {
  const walker = document.createTreeWalker(canvasElement, NodeFilter.SHOW_TEXT, stopWhereRead);

  return Array.unfold(walker, (state) => {
    const next = state.nextNode();

    if (Predicate.isNull(next)) {
      return Option.none();
    }

    return Option.some(Tuple.make(next, state));
  });
};

/**
 * The words of these.
 */
const wordsOf = (nodes: readonly Node[]): readonly (null | string)[] => {
  return Array.map(nodes, ({ textContent }) => {
    return textContent;
  });
};

/**
 * Everything that is read is inside the window with its margin beside it, and the words of a button have the room
 * beside them that it is made with. How far one thing is from another, the test of the layout measures in the app.
 */
export const fits = async ({ canvasElement }: Pick<ScreenContext, 'canvasElement'>) => {
  await settled(canvasElement);

  const texts = textsIn(canvasElement);

  await expect(texts.length).toBeGreaterThan(1);
  await expect(wordsOf(Array.filter(texts, isOutside))).toStrictEqual([]);
  await expect(wordsOf(Array.filter(within(canvasElement).queryAllByRole('button'), isSqueezed))).toStrictEqual([]);
};
