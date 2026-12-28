import { Array, Duration, Function } from 'effect';
import { expect, fireEvent, fn, type screen, waitFor } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, FORCED_COLORS, REDUCED_MOTION, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { Button } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';

/**
 * The line that stands beside it.
 */
const LINK = <Button buttonRef={null} isBusy={false} label="Reports are off" look="quiet" onPress={Function.constVoid} size="small" />;

/**
 * What finds the details in a story.
 */
type DetailsCanvas = Pick<typeof screen, 'findByRole' | 'queryByRole'>;

/**
 * How the details are found: by their name.
 */
const DETAILS = {
  name: 'Details',
};

/**
 * Waits until the details have come and stand: gives them. Details that are on their way out are not shown.
 */
const shown = async (canvas: DetailsCanvas) => {
  const details = await canvas.findByRole('group', DETAILS);

  await Promise.all(
    Array.map(details.getAnimations(), ({ finished }) => {
      return finished;
    }),
  );
  await expect(details).toBeVisible();

  return details;
};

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
 * Waits until the details are gone.
 */
const hidden = async (canvas: DetailsCanvas) => {
  await waitFor(async () => {
    await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
  });
};

/**
 * What holds on every screen, in the corner of the window: a label with one number or one word. What there is to know
 * beside it shows under the pointer, with the keyboard on it and after a tap: what follows from it, and below that the
 * versions in use, which can be copied for whoever asks which one a person has.
 *
 * - It never asks for anything: a person who does not care never has to look at it.
 * - Colour alone lifts it: the light passes through its word while something goes on, and stands in it where something
 *   new is there. At rest it is as quiet as the line beside it.
 * - It grows away from what stands beside it, so that nothing moves as its words change.
 * - A screen reader is told what is new, once, and never a percent.
 */
const meta = preview.meta({
  args: {
    copy: fn(() => {
      return Promise.resolve();
    }),
    details: ['A newer Stage arrives by itself.'],
    label: 'Stage',
    light: 'none',
    news: '',
    phase: 'installed',
    value: '1.4.0',
    versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
  },
  component: Notice,
  render: (args) => {
    return (
      <EmptyWindow>
        <Header link={LINK} notice={<Notice {...args} />} status={null} step={null} />
      </EmptyWindow>
    );
  },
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

AtRest.test('shows its details while the pointer is over it or over them', async ({ canvas, userEvent }) => {
  const notice = canvas.getByRole('button', {
    name: 'Stage 1.4.0',
  });

  await hidden(canvas);
  await userEvent.hover(notice);
  await shown(canvas);
  await userEvent.hover(canvas.getByText('A newer Stage arrives by itself.'));
  await shown(canvas);
  await userEvent.unhover(canvas.getByText('A newer Stage arrives by itself.'));
  await hidden(canvas);
});

AtRest.test('keeps its details to itself where it comes under a pointer that rests', async ({ canvas }) => {
  const notice = canvas.getByRole('button', {
    name: 'Stage 1.4.0',
  });

  await fireEvent.pointerOver(notice);
  await painted();
  await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
  await fireEvent.pointerMove(notice);
  await shown(canvas);
});

AtRest.test('keeps its details away after Escape while the pointer stays on it', async ({ canvas, userEvent }) => {
  const notice = canvas.getByRole('button', {
    name: 'Stage 1.4.0',
  });

  await userEvent.hover(notice);
  await shown(canvas);
  await userEvent.keyboard('{Escape}');
  await hidden(canvas);
  await fireEvent.pointerMove(notice);
  await painted();
  await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
});

AtRest.test('shows and describes itself with the keyboard on it, and Escape hides its details alone', async ({ canvas, userEvent }) => {
  await userEvent.tab();

  const notice = canvas.getByRole('button', {
    name: 'Stage 1.4.0',
  });

  await expect(notice).toHaveFocus();
  await shown(canvas);
  await expect(notice).toHaveAccessibleDescription('A newer Stage arrives by itself. Launcher 0.1.0 Stage 1.4.0');
  await userEvent.keyboard('{Escape}');
  await hidden(canvas);
  await expect(notice).toHaveFocus();
});

AtRest.test('keeps its details after a tap until something else is tapped', async ({ canvas, userEvent }) => {
  const notice = canvas.getByRole('button', {
    name: 'Stage 1.4.0',
  });

  await userEvent.pointer({
    keys: '[TouchA]',
    target: notice,
  });
  await shown(canvas);
  await userEvent.pointer({
    keys: '[TouchA]',
    target: canvas.getByRole('button', {
      name: 'Reports are off',
    }),
  });
  await hidden(canvas);
});

AtRest.test('copies the versions with the keyboard, and keeps its details meanwhile', async ({ args, canvas, userEvent }) => {
  await userEvent.tab();
  await shown(canvas);
  await userEvent.tab();
  await expect(
    canvas.getByRole('button', {
      name: 'Copy',
    }),
  ).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await canvas.findByRole('button', {
    name: 'Copied',
  });
  await expect(args.copy).toHaveBeenCalledExactlyOnceWith('Launcher 0.1.0, Stage 1.4.0');
  await shown(canvas);
});

AtRest.test('takes the keyboard back from its details as Escape hides them', async ({ canvas, userEvent }) => {
  await userEvent.tab();
  await shown(canvas);
  await userEvent.tab();
  await userEvent.keyboard('{Escape}');
  await hidden(canvas);
  await expect(
    canvas.getByRole('button', {
      name: 'Stage 1.4.0',
    }),
  ).toHaveFocus();
});

AtRest.test('keeps its details after a press while the versions are selected by hand', async ({ canvas, userEvent }) => {
  const version = canvas.getByText('Launcher 0.1.0');

  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Stage 1.4.0',
    }),
  );
  await shown(canvas);
  await userEvent.click(version);
  await painted();
  await shown(canvas);
  await expect(getComputedStyle(version).userSelect).toBe('text');
});

/**
 * Nothing follows from what it says, so its details are the versions alone.
 */
export const VersionsAlone = meta.story({
  args: {
    details: [],
    label: 'Launcher',
    phase: 'launcher',
    value: '0.1.0',
    versions: ['Launcher 0.1.0'],
  },
  name: 'Versions alone',
});

VersionsAlone.test('has no line between nothing and the versions', async ({ canvas, userEvent }) => {
  await userEvent.tab();
  await shown(canvas);
  await expect(canvas.queryByRole('separator')).toBeNull();
});

/**
 * Something of unknown length goes on: the light passes through its colours in the word that is there.
 */
export const Passing = meta.story({
  args: {
    details: ['The Launcher is looking for a newer Stage.'],
    light: 'passing',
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
    details: ['Version 1.5.0 is on its way.', '1.1 GB of 2.6 GB'],
    label: 'New Stage',
    news: 'A new Stage is on its way.',
    phase: 'downloading',
    value: <Figure isDecorative={false} part={0.42} text="42%" />,
  },
});

Counting.test('tells what is new without its figure', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toHaveTextContent(/^A new Stage is on its way\.$/u);
});

/**
 * Something new is there, in all the colours of the light, with its details open.
 */
export const Arrived = meta.story({
  args: {
    details: ['Version 1.5.0 is ready.', 'It opens the next time you start the Stage.'],
    label: 'New Stage',
    light: 'full',
    news: 'A new Stage is ready.',
    phase: 'ready',
    value: 'ready',
    versions: ['Launcher 0.1.0', 'Stage 1.5.0'],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await shown(canvas);
  },
  tags: ['picture'],
});

Arrived.test('is read in the reader’s own colours', FORCED_COLORS, async ({ canvas }) => {
  const { backgroundImage, color } = getComputedStyle(canvas.getByText('ready'));

  await expect(backgroundImage).toBe('none');
  await expect(color).not.toBe('rgba(0, 0, 0, 0)');
});

/**
 * The longest words there are. They ask for nothing the person has to do now, so they are as quiet as at rest.
 */
export const Longest = meta.story({
  args: {
    details: ['Version 10.21.30 is waiting for room on this disk.', 'Free 110.8 GB more, and it arrives by itself.'],
    label: 'New Stage needs',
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
