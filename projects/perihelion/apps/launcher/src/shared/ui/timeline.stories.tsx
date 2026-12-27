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
 * - The arrow keys move it as well as a pointer does.
 */
const meta = preview.meta({
  args: {
    end: 90,
    label: 'Moment of the Show',
    now: 32,
    onHold: fn<(moment: number) => void>(),
    onRelease: fn<() => void>(),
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

Middle.test('is reached with the keyboard, and tells when a key is let go', async ({ args, canvas, userEvent }) => {
  await userEvent.tab();
  await expect(canvas.getByRole('slider')).toHaveFocus();
  mocked(args.onRelease).mockClear();
  await userEvent.keyboard('{ArrowRight}');
  await expect(args.onRelease).toHaveBeenCalledOnce();
});

Middle.test('tells of each moment on the way', async ({ args, canvas }) => {
  await fireEvent.change(canvas.getByRole('slider'), {
    target: {
      value: '45',
    },
  });
  await expect(args.onHold).toHaveBeenCalledWith(45);
  await expect(args.onRelease).not.toHaveBeenCalled();
});

Middle.test('keeps its line in the reader’s own palette', FORCED_COLORS, async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getByRole('slider')).forcedColorAdjust).toBe('none');
});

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
