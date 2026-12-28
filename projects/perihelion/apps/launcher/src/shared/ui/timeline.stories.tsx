import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect, fn, mocked, waitFor } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, FORCED_COLORS, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { pointerOn, stepTo } from '#.storybook/timeline-hand.ts';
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
    onCancel: fn<() => void>(),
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

    await step('Shift changes nothing of an arrow', async () => {
      await expect(await movedBy('{Shift>}{ArrowRight}{/Shift}', args.onHold)).toBeCloseTo(32.9);
      await expect(await movedBy('{Shift>}{ArrowLeft}{/Shift}', args.onHold)).toBeCloseTo(31.1);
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

Middle.test('takes quick steps of a screen reader as one, and lets go a moment after the last', async ({ args, canvas }) => {
  const timeline = canvas.getByRole('slider');

  await stepTo(timeline, 40);
  await stepTo(timeline, 41);
  await stepTo(timeline, 42);
  await expect(args.onHold).toHaveBeenLastCalledWith(42);
  await expect(args.onRelease).not.toHaveBeenCalled();

  await waitFor(async () => {
    await expect(args.onRelease).toHaveBeenCalledExactlyOnceWith(42);
  });
});

Middle.test('lets go of a step at once where the focus leaves', async ({ args, canvas, step }) => {
  const timeline = canvas.getByRole('slider');

  await step('a step moves it', async () => {
    timeline.focus();
    await stepTo(timeline, 40);
    await expect(args.onRelease).not.toHaveBeenCalled();
  });

  await step('the focus leaves', async () => {
    timeline.blur();
    await expect(args.onRelease).toHaveBeenCalledExactlyOnceWith(40);
  });
});

// The story holds its moment, as a Show does whose Stage refuses to move.
Middle.test('takes the same step again after it led nowhere', async ({ args, canvas, step }) => {
  const timeline = canvas.getByRole('slider');

  await step('two steps to the same moment are both told', async () => {
    await stepTo(timeline, 45);
    await stepTo(timeline, 45);
    await expect(mocked(args.onHold).mock.calls).toEqual([[45], [45]]);
  });

  await step('so are two to the beginning', async () => {
    mocked(args.onHold).mockClear();
    await stepTo(timeline, 0);
    await stepTo(timeline, 0);
    await expect(mocked(args.onHold).mock.calls).toEqual([[0], [0]]);
  });
});

Middle.test('tells once of a pointer, also where the focus leaves while it holds', async ({ args, canvas, step }) => {
  const timeline = canvas.getByRole('slider');
  const pointer = pointerOn(timeline);

  await step('it holds the timeline, and the focus leaves', async () => {
    await pointer(0.6, 'pointerDown');
    await expect(args.onHold).toHaveBeenCalled();
    timeline.blur();
    await expect(args.onRelease).not.toHaveBeenCalled();
  });

  await step('it moves on and lets go', async () => {
    await pointer(0.7, 'pointerMove');
    await pointer(0.7, 'pointerUp');
    await expect(args.onRelease).toHaveBeenCalledOnce();
  });
});

Middle.test('leaves the first pointer its hold where a second one comes and is taken away', async ({ args, canvas, step }) => {
  const timeline = canvas.getByRole('slider');
  const pointer = pointerOn(timeline);
  const second = pointerOn(timeline, 2);

  await step('the second one comes and goes', async () => {
    await pointer(0.6, 'pointerDown');
    await second(0.2, 'pointerDown');
    await second(0.2, 'pointerCancel');
    await expect(args.onCancel).not.toHaveBeenCalled();
    await expect(args.onRelease).not.toHaveBeenCalled();
  });

  await step('the first one moves on and lets go', async () => {
    await pointer(0.7, 'pointerMove');
    await pointer(0.7, 'pointerUp');
    await expect(args.onRelease).toHaveBeenCalledOnce();
  });
});

Middle.test('goes back where a pointer is taken away, whether it moved or not, and can be held again', async ({ args, canvas, step }) => {
  const pointer = pointerOn(canvas.getByRole('slider'));

  await step('it is taken away before it moved', async () => {
    await pointer(0.6, 'pointerDown');
    await pointer(0.6, 'pointerCancel');
    await expect(args.onCancel).toHaveBeenCalledOnce();
  });

  await step('it is taken away after it moved', async () => {
    mocked(args.onCancel).mockClear();
    await pointer(0.6, 'pointerDown');
    await pointer(0.7, 'pointerMove');
    await pointer(0.7, 'pointerCancel');
    await expect(args.onCancel).toHaveBeenCalledOnce();
    await expect(args.onRelease).not.toHaveBeenCalled();
  });

  await step('the next one holds and lets go', async () => {
    mocked(args.onHold).mockClear();
    await pointer(0.6, 'pointerDown');
    await expect(args.onHold).toHaveBeenCalledOnce();
    await pointer(0.6, 'pointerUp');
    await expect(args.onRelease).toHaveBeenCalledOnce();
  });
});

Middle.test(
  'tells once of a key that is held down with another one',
  {
    tags: ['!dev'],
  },
  async ({ args, step }) => {
    await step('Tab goes to it', async () => {
      await pressKeys('{Tab}');
    });

    await step('a key that repeats while Shift is down is let go of once', async () => {
      mocked(args.onRelease).mockClear();
      await pressKeys('{Shift>}{PageUp>3}{/PageUp}{/Shift}');
      await expect(args.onRelease).toHaveBeenCalledOnce();
    });

    await step('Shift that comes up while an arrow is down lets go of nothing', async () => {
      mocked(args.onRelease).mockClear();
      await pressKeys('{ArrowRight>3}{Shift}');
      await expect(args.onRelease).not.toHaveBeenCalled();
      await pressKeys('{/ArrowRight}');
      await expect(args.onRelease).toHaveBeenCalledOnce();
    });
  },
);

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
