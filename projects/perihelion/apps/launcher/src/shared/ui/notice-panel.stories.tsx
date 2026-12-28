import { expect, fn, within } from 'storybook/test';

import { newsIn, NoticeInWindow, partOf, shown } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { Button } from '#src/shared/ui/button.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';

/**
 * What a press on the button of the notice does.
 */
const onRestart = fn<() => void>();

/**
 * A newer Launcher that is ready, with the button that restarts for it.
 */
const RESTART = {
  action: <Button buttonRef={null} isBusy={false} label="Restart to update" look="main" onPress={onRestart} size="small" />,
  details: ['Launcher 0.2.0 is ready.', 'Restarting closes the Stage.'],
  key: 'restart',
};

/**
 * What there is to know beside a notice where something is to be done or two things are new, open under the keyboard.
 *
 * - Each thing the notice is about has a part of its own, in the order of the versions below.
 * - A part says what is so and what follows from it. Its button takes the next step, and stands below the line that
 *   says what the step costs.
 * - One button of a panel at most has the main look.
 */
const meta = preview.meta({
  args: {
    copy: fn(() => {
      return Promise.resolve();
    }),
    label: 'New Launcher',
    light: 'full',
    news: ['A new Launcher is ready.', ''],
    parts: [RESTART],
    phase: 'restart',
    value: 'ready',
    versions: ['Launcher 0.1.0', 'Stage 1.4.0'],
  },
  component: Notice,
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    await shown(canvas);
  },
  render: NoticeInWindow,
  title: 'Parts/Notice panel',
});

/**
 * Something new is there and can be had at once: the button stands below what it does, and a screen reader says both.
 */
export const WithAButton = meta.story({
  name: 'With a button',
  tags: ['picture'],
});

WithAButton.test('names its button by what it does, in a group of what follows from it', async ({ canvas }) => {
  const button = within(
    canvas.getByRole('group', {
      name: 'Launcher 0.2.0 is ready. Restarting closes the Stage.',
    }),
  ).getByRole('button', {
    name: 'Restart to update',
  });

  await expect(button).toBeVisible();
});

WithAButton.test('is reached and pressed with the keyboard, before the versions', async ({ canvas, userEvent }) => {
  onRestart.mockClear();
  await userEvent.tab();
  await expect(
    canvas.getByRole('button', {
      name: 'Restart to update',
    }),
  ).toHaveFocus();
  await userEvent.keyboard('{Enter}');
  await expect(onRestart).toHaveBeenCalledOnce();
  await shown(canvas);
});

/**
 * Two things are new. The one there is something to do about is said at a glance, and each has a part of its own.
 */
export const TwoAtOnce = meta.story({
  args: {
    news: ['A new Launcher is ready.', 'A new Stage is on its way.'],
    parts: [RESTART, partOf('Stage 1.5.0 is on its way.', '1.1 GB of 2.6 GB')],
  },
  name: 'Two at once',
  tags: ['picture'],
});

TwoAtOnce.test('describes itself with both, and tells the news of each', async ({ canvas }) => {
  await expect(
    canvas.getByRole('button', {
      name: 'New Launcher ready',
    }),
  ).toHaveAccessibleDescription('Launcher 0.2.0 is ready. Restarting closes the Stage. Stage 1.5.0 is on its way. 1.1 GB of 2.6 GB Launcher 0.1.0 Stage 1.4.0');
  await expect(newsIn(canvas)).toStrictEqual(['A new Launcher is ready.', 'A new Stage is on its way.']);
});

/**
 * The longest words there are. They ask for nothing the person has to do now, so they are as quiet as at rest.
 */
export const Longest = meta.story({
  args: {
    label: 'New Stage needs',
    light: 'none',
    news: ['', ''],
    parts: [partOf('Perihelion is on another disk than your home folder.', 'Move it to the disk of your home folder, and open it there.'), partOf('Stage 10.21.30 is waiting for room on this disk.', 'Free 110.8 GB more, and it arrives by itself.')],
    phase: 'waiting',
    value: '110.8 GB more',
    versions: ['Launcher 10.20.30', 'Stage 10.20.30'],
  },
});

Longest.test('stands inside the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const details = await shown(canvas);
  const { bottom, left, right } = details.getBoundingClientRect();

  await expect(left).toBeGreaterThan(0);
  await expect(right).toBeLessThan(innerWidth);
  await expect(bottom).toBeLessThan(innerHeight);
});
