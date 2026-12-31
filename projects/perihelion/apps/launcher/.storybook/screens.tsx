import { Array, Cause, Clock, Duration, Effect, Function, Number, Option, pipe, Predicate, String } from 'effect';
import { expect, spyOn, userEvent, within } from 'storybook/test';

import { HeldLauncher, SCREEN_NAMES, screenOf } from '#.storybook/held-launcher.tsx';
import { placeOfWords, textsIn } from '#.storybook/place-of-words.ts';
import { OPENING_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import type { FilledField } from '#tests/helpers/filled-fields.ts';
import type { PressedButton } from '#tests/helpers/measured-screen.ts';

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
 * The longest a story waits for what comes with a screen: that, and a second for a busy machine.
 */
const LONGEST_WAIT = Duration.millis(LONGEST_ENTRANCE + 1000);

/**
 * What a failed story calls an animation: its name in the stylesheet, or what moves over, and how far it is.
 */
const nameOf = (animation: Animation): string => {
  const { id, playState } = animation;

  if (Predicate.hasProperty(animation, 'animationName') && Predicate.isString(animation.animationName)) {
    return `${animation.animationName} (${playState})`;
  }

  if (Predicate.hasProperty(animation, 'transitionProperty') && Predicate.isString(animation.transitionProperty)) {
    return `${animation.transitionProperty} (${playState})`;
  }

  return `${id} (${playState})`;
};

/**
 * The failure of a story whose animations have not all come to their end in time.
 */
const notThere = (animations: readonly Animation[]) => {
  const unfinished = Array.filter(animations, ({ playState }) => {
    return playState !== 'finished';
  });

  return Effect.die(new Error(`Not there after ${Duration.format(LONGEST_WAIT)}: ${Array.join(Array.map(unfinished, nameOf), ', ')}`));
};

/**
 * Waits for the end of an animation. One that is taken away with its element has ended, too.
 */
const ended = ({ finished }: Animation) => {
  return Effect.ignore(
    Effect.tryPromise({
      catch: Function.constVoid,
      try: Function.constant(finished),
    }),
  );
};

/**
 * Waits until everything that comes with a screen is there, so that nothing is looked
 * at while it is half dark. What is not there in time fails the story by its name.
 */
const settled = async ({ ownerDocument }: HTMLElement) => {
  const entrances = Array.filter(ownerDocument.getAnimations(), ({ effect }) => {
    const end = effect?.getComputedTiming().endTime;

    return Predicate.isNumber(end) && end < LONGEST_ENTRANCE;
  });

  await Effect.runPromise(
    Effect.forEach(entrances, ended, {
      concurrency: 'unbounded',
      discard: true,
    }).pipe(
      Effect.timeoutOrElse({
        duration: LONGEST_WAIT,
        orElse: () => {
          return notThere(entrances);
        },
      }),
    ),
  );
};

/**
 * Writes the texts into their fields, each at once, as from the clipboard.
 */
const fill = async (canvasElement: HTMLElement, [field, ...rest]: readonly FilledField[]) => {
  if (Predicate.isUndefined(field)) {
    return;
  }

  await userEvent.click(within(canvasElement).getByLabelText(field.label));
  await userEvent.paste(field.text);
  await fill(canvasElement, rest);
};

/**
 * Fills in what comes before a press, presses the button or the switch, and waits for the words it leads to.
 */
const press = async (canvasElement: HTMLElement, { button, fills = [], role = 'button', shown }: PressedButton) => {
  const canvas = within(canvasElement);

  const found = await canvas.findByRole(role, {
    name: button,
  });

  await fill(canvasElement, fills);
  await userEvent.click(found);
  await canvas.findAllByText(shown, {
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
 * Holds the clock the moment of a playing Show is counted by, and no other: React, the
 * browser's animations and the tests go by `performance.now()`, which has to go on.
 */
const holdClock = async () => {
  const clock = Effect.runSync(Effect.clockWith(Effect.succeed));
  const now = Effect.runSync(clock.monotonicTimeNanos);

  spyOn(clock, 'monotonicTimeNanosUnsafe').mockReturnValue(now);
  // The clock of Effect reads itself through that, which its next version may change without a word.
  await expect(Effect.runSync(Clock.monotonicTimeNanos), 'the held clock').toBe(now);
};

/**
 * Does what a story does while the time the Launcher gives a running Stage passes at once, and
 * any other as it does. Afterwards all pass as they do again: the checks of a story wait, too.
 */
export const withoutStageTime = (play: (context: ScreenContext) => Promise<void>) => {
  return async (context: ScreenContext) => {
    const clock = Effect.runSync(Effect.clockWith(Effect.succeed));
    const { answer } = Effect.runSync(StageLimits);
    const sleep = clock.sleep.bind(clock);

    const held = spyOn(clock, 'sleep').mockImplementation((time) => {
      if (Duration.equals(time, answer)) {
        return Effect.void;
      }

      return sleep(time);
    });

    await play(context).finally(() => {
      held.mockRestore();
    });
  };
};

/**
 * What every story of a screen has: the window the Launcher opens with, the presses that
 * lead there, and a clock that stands still, so that a playing Show stays at its moment.
 */
export const SCREEN_META = {
  argTypes: {
    screen: {
      options: SCREEN_NAMES,
    },
  },
  beforeEach: holdClock,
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
