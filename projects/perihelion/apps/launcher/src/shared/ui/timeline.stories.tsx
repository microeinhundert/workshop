import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect, fireEvent, fn, mocked } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, FORCED_COLORS, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { Name } from '#src/shared/ui/name.tsx';
import { Timeline } from '#src/shared/ui/timeline.tsx';

/**
 * The line a hand moves over the name of a poster, whose light reaches as far as the line stands.
 *
 * - It is there only while there is a Show to move, and always lies over the name with the same part.
 * - It tells of every moment on the way, and once when the hand lets go: only then is the Stage asked.
 * - The arrow keys move it as well as a pointer does. A key that is held down is let go of once, as it comes up.
 *
 * @summary Moves the Show to another moment, while there is a Show; to only tell of work, take the hidden progress.
 */
const meta = preview.meta({
  args: {
    end: 90,
    label: 'Moment of the Show',
    now: 32,
    onHold: fn<(moment: number) => void>(),
    onRelease: fn<(moment: number) => void>(),
    text: '0:32 of 1:30',
  },
  component: Timeline,
  decorators: [
    (Story) => {
      return (
        <EmptyWindow>
          <Story />
        </EmptyWindow>
      );
    },
  ],
  parameters: WINDOW_PARAMETERS,
  render: (args) => {
    return (
      <>
        <Name
          light={{
            kind: 'line',
            part: args.now / args.end,
          }}
          place="whole"
        />
        <Timeline {...args} />
      </>
    );
  },
  title: 'Parts/Timeline',
});

/**
 * In the middle of the Show.
 */
export const Middle = meta.story({
  tags: ['picture'],
});

Middle.test('is read out as a moment', async ({ canvas }) => {
  const timeline = canvas.getByRole('slider', {
    name: 'Moment of the Show',
  });

  await expect(timeline).toHaveAttribute('aria-valuetext', '0:32 of 1:30');
});

Middle.test('is reached with the keyboard, and tells when a key is let go', async ({ args, canvas, step }) => {
  await step('Tab goes to it', async () => {
    await pressKeys('{Tab}');
    await expect(canvas.getByRole('slider')).toHaveFocus();
  });

  await step('an arrow key moves it, and it tells once', async () => {
    mocked(args.onRelease).mockClear();
    await pressKeys('{ArrowRight}');
    await expect(args.onRelease).toHaveBeenCalledOnce();
  });
});

/**
 * Presses a key on the timeline and gives the moment it was moved to. The story holds its moment at 0:32, so every key
 * starts from there.
 */
const movedBy = async (keys: string, onHold: (moment: number) => void) => {
  mocked(onHold).mockClear();
  await pressKeys(keys);
  await expect(onHold).toHaveBeenCalledOnce();

  return mocked(onHold).mock.calls[0]?.[0];
};

// A page can only say that a key was pressed, which moves no slider.
Middle.test(
  'is moved by the arrow keys, and to its ends by Home and End',
  {
    tags: ['!dev'],
  },
  async ({ args, step }) => {
    await step('Tab goes to it', async () => {
      await pressKeys('{Tab}');
    });

    await step('the right arrow moves it on', async () => {
      await expect(await movedBy('{ArrowRight}', args.onHold)).toBeCloseTo(32.9);
    });

    await step('the left arrow moves it back', async () => {
      await expect(await movedBy('{ArrowLeft}', args.onHold)).toBeCloseTo(31.1);
    });

    await step('Home moves it to the beginning', async () => {
      await expect(await movedBy('{Home}', args.onHold)).toBe(0);
    });

    await step('End moves it to the end', async () => {
      await expect(await movedBy('{End}', args.onHold)).toBe(90);
    });
  },
);

Middle.test('tells once of a key that is held down, when it comes up', async ({ args, step }) => {
  await step('the key repeats, and every repeat moves the timeline', async () => {
    await pressKeys('{Tab}');
    mocked(args.onHold).mockClear();
    mocked(args.onRelease).mockClear();
    await pressKeys('{ArrowRight>3}');
    await expect(args.onHold).toHaveBeenCalledTimes(3);
    await expect(args.onRelease).not.toHaveBeenCalled();
  });

  await step('it comes up', async () => {
    await pressKeys('{/ArrowRight}');
    await expect(args.onRelease).toHaveBeenCalledOnce();
  });
});

Middle.test('takes a step of a screen reader, which presses no key, as moved and let go of', async ({ args, canvas }) => {
  await fireEvent.change(canvas.getByRole('slider'), {
    target: {
      value: '45',
    },
  });
  await expect(args.onHold).toHaveBeenCalledWith(45);
  await expect(args.onRelease).toHaveBeenCalledExactlyOnceWith(45);
});

Middle.test(
  'keeps its line in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByRole('slider')).forcedColorAdjust).toBe('none');
  },
);

/**
 * At the first moment.
 */
export const Beginning = meta.story({
  args: {
    now: 0,
    text: '0:00 of 1:30',
  },
});

/**
 * At the last one.
 */
export const End = meta.story({
  args: {
    now: 90,
    text: '1:30 of 1:30',
  },
});
