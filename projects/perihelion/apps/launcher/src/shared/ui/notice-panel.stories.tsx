import { pressKeys } from '@microeinhundert/storybook/keys';
import { Array, Boolean } from 'effect';
import { type ComponentProps, type ReactElement, useState } from 'react';
import { expect, fireEvent, fn, within } from 'storybook/test';

import { hidden, newsIn, NoticeInWindow, partOf, shown } from '#.storybook/notice-stories.tsx';
import { isDrawnNarrow, placeAcross, placeOf } from '#.storybook/place-of-words.ts';
import preview from '#.storybook/preview.ts';
import { SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';

/**
 * What a press on the button of the notice does.
 */
const onRestart = fn<() => void>();

/**
 * A newer Launcher that is ready, with the button that restarts for it.
 */
const RESTART = {
  action: <ButtonCommand buttonRef={null} isBusy={false} label="Restart to update" look="main" onPress={onRestart} size="small" />,
  details: ['Launcher 0.2.0 is ready.', 'Restarting closes the Stage.'],
  key: 'restart',
  refusal: [],
};

/**
 * The button that restarts for the newer Launcher.
 */
const RESTARTING = {
  name: 'Restart to update',
};

/**
 * The part of the notice once the restart was refused.
 */
const REFUSED = {
  name: 'The new Launcher can’t open now. It tries again at the next start.',
};

/**
 * What there is to know beside a notice where something is to be done or two things are new, open under the keyboard.
 *
 * - Each thing the notice is about has a part of its own, in the order of the versions below.
 * - A part says what is so and what follows from it. Its button takes the
 *   next step, and stands below the line that says what the step costs.
 * - Where a press on the button is refused, that is said over it in place of those lines, behind the bar of a note.
 * - One button of a panel at most has the main look.
 *
 * @summary Says beside the notice what follows from it and offers the next step; at a glance, the notice says enough.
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
  play: async ({ canvas }) => {
    await pressKeys('{Tab}');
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

WithAButton.test('is reached and pressed with the keyboard, before the versions', async ({ canvas, step }) => {
  onRestart.mockClear();

  await step('Tab goes on from the notice to the button', async () => {
    await pressKeys('{Tab}');
    await expect(canvas.getByRole('button', RESTARTING)).toHaveFocus();
  });

  await step('Enter presses it, and the details stay', async () => {
    await pressKeys('{Enter}');
    await expect(onRestart).toHaveBeenCalledOnce();
    await shown(canvas);
  });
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
 * A notice whose button is refused at one press and under way at the next, as a command that is asked for again is.
 */
const RefusingNotice = (props: ComponentProps<typeof Notice>): ReactElement => {
  const [isRefused, setIsRefused] = useState(false);

  const restart = {
    ...RESTART,
    action: (
      <ButtonCommand
        buttonRef={null}
        isBusy={false}
        label="Restart to update"
        look="main"
        onPress={() => {
          setIsRefused(Boolean.not);
        }}
        size="small"
      />
    ),
    refusal: isRefused ? ['The new Launcher can’t open now.', 'It tries again at the next start.'] : [],
  };

  return <NoticeInWindow {...props} parts={[restart]} />;
};

/**
 * A press that did not work. What became of it takes the place of the lines over
 * the button, where the person looks, and the button stays under the pointer.
 */
export const Refused = meta.story({
  play: async ({ canvas, step, userEvent }) => {
    await step('a press on the notice shows its details', async () => {
      await userEvent.click(
        canvas.getByRole('button', {
          name: 'New Launcher ready',
        }),
      );
      await shown(canvas);
    });

    await step('a press on the button is refused', async () => {
      await userEvent.click(canvas.getByRole('button', RESTARTING));
      await canvas.findByRole('group', REFUSED);
    });
  },
  render: RefusingNotice,
  tags: ['picture'],
});

Refused.test('is told as it comes, and names the button in place of the lines', async ({ canvas }) => {
  const group = canvas.getByRole('group', REFUSED);

  await expect(within(group).getByRole('button', RESTARTING)).toHaveFocus();
  await expect(within(group).getByRole('status')).toHaveTextContent(REFUSED.name);
});

Refused.test('moves nothing as it comes and goes', async ({ canvas, userEvent }) => {
  const button = canvas.getByRole('button', RESTARTING);
  const details = await shown(canvas);
  // The room of the refusal is cut for the Launcher's narrow face. A system without it draws the refusal in a line
  // more, and there only what stands across the window stays.
  const placeIn = isDrawnNarrow(button) ? placeOf : placeAcross;
  const refused = Array.map([button, details], placeIn);

  await userEvent.click(button);
  await canvas.findByRole('group', {
    name: 'Launcher 0.2.0 is ready. Restarting closes the Stage.',
  });
  await expect(Array.map([button, details], placeIn)).toStrictEqual(refused);
});

/**
 * A story whose press has not been refused yet, so that the refusal comes only once the person has gone on.
 */
const NOT_REFUSED_YET = {
  render: RefusingNotice,
};

WithAButton.test('shows a refusal to a person who has gone on meanwhile, until they press something else', NOT_REFUSED_YET, async ({ canvas, step, userEvent }) => {
  const button = canvas.getByRole('button', RESTARTING);

  await step('Escape hides the details', async () => {
    await pressKeys('{Escape}');
    await hidden(canvas);
  });

  await step('the answer to the press comes, and shows them again', async () => {
    await fireEvent.click(button);
    await shown(canvas);
    await expect(canvas.getByRole('group', REFUSED)).toBeVisible();
  });

  await step('a press on something else hides them', async () => {
    await userEvent.click(canvas.getByRole('banner'));
    await hidden(canvas);
  });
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
