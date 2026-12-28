import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect, fn } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { FORCED_COLORS, Ground, HIGHER_CONTRAST, Row, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';

/**
 * What a person presses. Its look says how much it asks to be pressed, and nothing else does.
 *
 * - One `slab` on a poster, or one `main` on a page: the step most people take next. Never two of them.
 * - Two `other` where the choice is the person's, as in the question of reports: neither may look like the better one.
 * - `quiet` for a way out. It has no frame, so it needs the room a frame would take.
 * - The label begins with what happens, and says it alone: "Use softened flashes", not "OK".
 * - While its command is under way it is busy: it keeps its place and the focus. It is never taken away or disabled.
 *
 * @summary Starts a command, one for each thing a person can do now; to load another page, take the button link.
 */
const meta = preview.meta({
  args: {
    buttonRef: null,
    isBusy: false,
    label: 'Start the Stage',
    look: 'main',
    onPress: fn<() => void>(),
    size: 'normal',
  },
  component: ButtonCommand,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Button',
});

/**
 * The step a page is there for.
 */
export const Main = meta.story();

Main.test('tells of a press', async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button'));
  await expect(args.onPress).toHaveBeenCalledOnce();
});

Main.test('takes a held Enter for one press', async ({ args }) => {
  await pressKeys('{Tab}{Enter>3/}');
  await expect(args.onPress).toHaveBeenCalledOnce();
});

Main.test('is reached and pressed with the keyboard, and shows where it is', async ({ args, canvas, step }) => {
  const button = canvas.getByRole('button');

  await step('Tab goes to it and draws its line', async () => {
    await pressKeys('{Tab}');
    await expect(button).toHaveFocus();
    await expect(getComputedStyle(button).outlineStyle).toBe('solid');
  });

  await step('Enter presses it', async () => {
    await pressKeys('{Enter}');
    await expect(args.onPress).toHaveBeenCalledOnce();
  });

  await step('the space bar presses it, too', async () => {
    await pressKeys(' ');
    await expect(args.onPress).toHaveBeenCalledTimes(2);
  });
});

Main.test(
  'has a frame in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByRole('button')).borderBlockStartStyle).toBe('solid');
  },
);

/**
 * All of them from the loudest to the quietest: the slab of a poster, the main step of a page, one beside it, and a way
 * out.
 */
export const Looks = meta.story({
  render: ({ look: _look, ...args }) => {
    return (
      <Row>
        <ButtonCommand {...args} label="Start" look="slab" />
        <ButtonCommand {...args} look="main" />
        <ButtonCommand {...args} label="Try again" look="other" />
        <ButtonCommand {...args} label="Close the Stage" look="quiet" />
      </Row>
    );
  },
  tags: ['picture'],
});

/**
 * A step beside the main one, or one of several that are equal.
 */
export const Other = meta.story({
  args: {
    label: 'Try again',
    look: 'other',
  },
});

Other.test('has a stronger frame in higher contrast', HIGHER_CONTRAST, async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getByRole('button')).boxShadow).toBe('rgb(246, 243, 238) 0px 0px 0px 3px inset');
});

/**
 * A way out, in underlined words.
 */
export const Quiet = meta.story({
  args: {
    label: 'Close the Stage',
    look: 'quiet',
  },
});

/**
 * The one thing to do on a poster, as large as its title. Its word widens under the pointer, as the name's letters do.
 */
export const Slab = meta.story({
  args: {
    label: 'Start',
    look: 'slab',
  },
});

/**
 * In the header, where it does not grow with the window. It still takes a press on the height a finger needs.
 */
export const Small = meta.story({
  args: {
    look: 'other',
    size: 'small',
  },
});

Small.test('takes a press on 44 pixels', async ({ canvas }) => {
  const button = canvas.getByRole('button');
  const { bottom, left, top, width } = button.getBoundingClientRect();
  const middle = left + width / 2;
  const reach = (44 - (bottom - top)) / 2 - 1;

  await expect(button.contains(document.elementFromPoint(middle, top - reach))).toBe(true);
  await expect(button.contains(document.elementFromPoint(middle, bottom + reach))).toBe(true);
});

/**
 * While its command is under way: it keeps its place and the focus, and takes no press.
 */
export const Busy = meta.story({
  args: {
    isBusy: true,
  },
});

Busy.test('takes no press but keeps the focus', async ({ args, canvas, userEvent }) => {
  const button = canvas.getByRole('button');

  await userEvent.click(button);
  await expect(button).toHaveFocus();
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(args.onPress).not.toHaveBeenCalled();
});

/**
 * The shortest label. The button keeps its least width, so that its place is as easy to hit as that of any other.
 */
export const ShortestLabel = meta.story({
  args: {
    label: 'Play',
  },
  name: 'Shortest label',
});

/**
 * The longest label there is. The button grows with it, and the room beside its words stays.
 */
export const LongestLabel = meta.story({
  args: {
    label: 'Use softened flashes',
  },
  name: 'Longest label',
});

LongestLabel.test('keeps the room beside its words in the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const button = canvas.getByRole('button').getBoundingClientRect();
  const label = canvas.getByText('Use softened flashes').getBoundingClientRect();

  await expect(label.left - button.left).toBeCloseTo(24 * 0.92, 0);
  await expect(button.right - label.right).toBeCloseTo(24 * 0.92, 0);
});
