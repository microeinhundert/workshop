import { pressKeys } from '@microeinhundert/storybook/keys';
import { Duration } from 'effect';
import { expect, fireEvent, fn } from 'storybook/test';

import { DETAILS, hidden, newsIn, NoticeInWindow, partOf, shown } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { FORCED_COLORS, REDUCED_MOTION, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';

/**
 * How long the window is given to show what became of an event, a few of its frames.
 */
const FRAMES = Duration.toMillis(Duration.millis(50));

/**
 * Waits until the window has shown what became of the last event, by an animation that moves nothing.
 */
const painted = async () => {
  await document.body.animate([], FRAMES).finished;
};

/**
 * The notice at rest.
 */
const NOTICE = {
  name: 'Stage 1.4.0',
};

/**
 * What holds on every screen, in the corner of the window: a label with one number or one word. What there is to know
 * beside it shows under the pointer, with the keyboard on it and after a tap: what follows from it, a part for each
 * thing it is about, and below that the versions in use, which can be copied for whoever asks which one a person has.
 *
 * - It never asks for anything: a person who does not care never has to look at it. What can be done stands with what
 *   there is to know.
 * - It says one thing at a glance, however many there are to know of.
 * - Colour alone lifts it: the light passes through its word while something goes on, and stands in it where something
 *   new is there. At rest it is as quiet as the line beside it.
 * - It grows away from what stands beside it, so that nothing moves as its words change.
 * - A screen reader is told what is new, once, and never a percent.
 *
 * @summary Says on every screen what is installed and what is newer; what goes on behind a page goes into the status.
 */
const meta = preview.meta({
  args: {
    copy: fn(() => {
      return Promise.resolve();
    }),
    label: 'Stage',
    light: 'none',
    news: ['', ''],
    parts: [partOf('Newer versions arrive by themselves.')],
    phase: 'installed',
    value: '1.4.0',
    versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
  },
  component: Notice,
  render: NoticeInWindow,
  title: 'Parts/Notice',
});

/**
 * At rest: nothing new, and nothing to do.
 */
export const AtRest = meta.story({
  name: 'At rest',
});

AtRest.test('lets none of the light through its word', async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getByText('1.4.0')).backgroundImage).toBe('none');
});

AtRest.test('shows its details while the pointer is over it or over them', async ({ canvas, step, userEvent }) => {
  const notice = canvas.getByRole('button', NOTICE);

  await hidden(canvas);

  await step('the pointer over it shows them', async () => {
    await userEvent.hover(notice);
    await shown(canvas);
  });

  await step('they stay while the pointer is over them', async () => {
    await userEvent.hover(canvas.getByText('Newer versions arrive by themselves.'));
    await shown(canvas);
  });

  await step('they go as the pointer leaves', async () => {
    await userEvent.unhover(canvas.getByText('Newer versions arrive by themselves.'));
    await hidden(canvas);
  });
});

AtRest.test('keeps its details to itself where it comes under a pointer that rests', async ({ canvas, step }) => {
  const notice = canvas.getByRole('button', NOTICE);

  await step('it comes under the pointer and shows nothing', async () => {
    await fireEvent.pointerOver(notice);
    await painted();
    await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
  });

  await step('the pointer moves, which shows them', async () => {
    await fireEvent.pointerMove(notice);
    await shown(canvas);
  });
});

AtRest.test('keeps its details away after Escape while the pointer stays on it', async ({ canvas, step, userEvent }) => {
  const notice = canvas.getByRole('button', NOTICE);

  await step('the pointer over it shows them', async () => {
    await userEvent.hover(notice);
    await shown(canvas);
  });

  await step('Escape hides them', async () => {
    await pressKeys('{Escape}');
    await hidden(canvas);
  });

  await step('the pointer moves on it and shows nothing', async () => {
    await fireEvent.pointerMove(notice);
    await painted();
    await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
  });
});

AtRest.test('shows and describes itself with the keyboard on it, and Escape hides its details alone', async ({ canvas, step }) => {
  const notice = canvas.getByRole('button', NOTICE);

  await step('Tab goes to it and shows its details, which describe it', async () => {
    await pressKeys('{Tab}');
    await expect(notice).toHaveFocus();
    await shown(canvas);
    await expect(notice).toHaveAccessibleDescription('Newer versions arrive by themselves. Launcher 0.1.0 Stage 1.4.0');
  });

  await step('Escape with Shift, Option, Control or Command leaves them there', async () => {
    await pressKeys('{Shift>}{Escape}{/Shift}{Alt>}{Escape}{/Alt}{Control>}{Escape}{/Control}{Meta>}{Escape}{/Meta}');
    await painted();
    await expect(notice).toHaveAttribute('aria-expanded', 'true');
  });

  await step('Escape hides them, and the focus stays', async () => {
    await pressKeys('{Escape}');
    await hidden(canvas);
    await expect(notice).toHaveFocus();
  });
});

AtRest.test('keeps its details after a tap until something else is tapped', async ({ canvas, step, userEvent }) => {
  await step('a tap on it shows them', async () => {
    await userEvent.pointer({
      keys: '[TouchA]',
      target: canvas.getByRole('button', NOTICE),
    });
    await shown(canvas);
  });

  await step('a tap on something else hides them', async () => {
    await userEvent.pointer({
      keys: '[TouchA]',
      target: canvas.getByRole('button', {
        name: 'Reports are off',
      }),
    });
    await hidden(canvas);
  });
});

AtRest.test('copies the versions with the keyboard, and keeps its details meanwhile', async ({ args, canvas, step }) => {
  await step('Tab goes to it and shows its details', async () => {
    await pressKeys('{Tab}');
    await shown(canvas);
  });

  await step('Tab goes on to the button in them', async () => {
    await pressKeys('{Tab}');
    await expect(
      canvas.getByRole('button', {
        name: 'Copy',
      }),
    ).toHaveFocus();
  });

  await step('Enter copies the versions, and the details stay', async () => {
    await pressKeys('{Enter}');
    await canvas.findByRole('button', {
      name: 'Copied',
    });
    await expect(args.copy).toHaveBeenCalledExactlyOnceWith('Launcher 0.1.0, Stage 1.4.0');
    await shown(canvas);
  });
});

AtRest.test('takes the keyboard back from its details as Escape hides them', async ({ canvas, step }) => {
  await step('Tab goes to it and shows its details', async () => {
    await pressKeys('{Tab}');
    await shown(canvas);
  });

  await step('Escape on the button in them hides them, and the focus goes back', async () => {
    await pressKeys('{Tab}');
    await pressKeys('{Escape}');
    await hidden(canvas);
    await expect(canvas.getByRole('button', NOTICE)).toHaveFocus();
  });
});

AtRest.test('keeps its details after a press while the versions are selected by hand', async ({ canvas, step, userEvent }) => {
  const version = canvas.getByText('Launcher 0.1.0');

  await step('a press on it shows them', async () => {
    await userEvent.click(canvas.getByRole('button', NOTICE));
    await shown(canvas);
  });

  await step('a press on a version leaves them there', async () => {
    await userEvent.click(version);
    await painted();
    await shown(canvas);
    await expect(getComputedStyle(version).userSelect).toBe('text');
  });
});

/**
 * Something of unknown length goes on: the light passes through its colours in the word that is there.
 */
export const Passing = meta.story({
  args: {
    light: 'passing',
    parts: [partOf('The Launcher is looking for newer versions.')],
  },
});

Passing.test('stands still where less motion is asked for', REDUCED_MOTION, async ({ canvas }) => {
  await expect(canvas.getByText('1.4.0').getAnimations()).toHaveLength(0);
});

/**
 * Something whose end is known, in the colour the light has at its part.
 */
export const Counting = meta.story({
  args: {
    label: 'New Stage',
    news: ['', 'A new Stage is on its way.'],
    parts: [partOf('Stage 1.5.0 is on its way.', '1.1 GB of 2.6 GB')],
    phase: 'downloading',
    value: <Figure isDecorative={false} part={0.42} text="42%" />,
  },
});

Counting.test('tells what is new without its figure', async ({ canvas }) => {
  await expect(newsIn(canvas)).toStrictEqual(['', 'A new Stage is on its way.']);
});

/**
 * Something new is there, in all the colours of the light, with its details open.
 */
export const Arrived = meta.story({
  args: {
    label: 'New Stage',
    light: 'full',
    news: ['', 'A new Stage is ready.'],
    parts: [partOf('Stage 1.5.0 is ready.', 'It opens the next time you start the Stage.')],
    phase: 'ready',
    value: 'ready',
    versions: ['Launcher 0.1.0', 'Stage 1.5.0'],
  },
  play: async ({ canvas }) => {
    await pressKeys('{Tab}');
    await shown(canvas);
  },
  tags: ['picture'],
});

Arrived.test(
  'is read in the reader’s own colours',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    const { backgroundImage, color } = getComputedStyle(canvas.getByText('ready'));

    await expect(backgroundImage).toBe('none');
    await expect(color).not.toBe('rgba(0, 0, 0, 0)');
  },
);

/**
 * The longest words there are. They ask for nothing the person has to do now, so they are as quiet as at rest.
 */
export const Longest = meta.story({
  args: {
    label: 'New Stage needs',
    parts: [partOf('Stage 10.21.30 is waiting for room on this disk.', 'Free 110.8 GB more, and it arrives by itself.')],
    phase: 'waiting',
    value: '110.8 GB more',
    versions: ['Launcher 10.20.30', 'Stage 10.20.30'],
  },
});

Longest.test('keeps its details inside the smallest window', SMALLEST_WINDOW, async ({ canvas, userEvent }) => {
  await userEvent.hover(
    canvas.getByRole('button', {
      name: 'New Stage needs 110.8 GB more',
    }),
  );

  const details = await shown(canvas);
  const { bottom, left, right } = details.getBoundingClientRect();

  await expect(left).toBeGreaterThan(0);
  await expect(right).toBeLessThan(innerWidth);
  await expect(bottom).toBeLessThan(innerHeight);
});
