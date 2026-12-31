import { expect, fn } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Check } from '#src/shared/ui/check.tsx';

/**
 * A box to say that something is done. It shows what is stored, so it is ticked once the change is saved.
 *
 * @summary Says that something is done, or takes that back. What only opens and closes is a Folded.
 */
const meta = preview.meta({
  args: {
    isChecked: false,
    name: 'I merged: The basket keeps its bread',
    onPress: fn<() => void>(),
  },
  component: Check,
  title: 'Parts/Check',
});

/**
 * Not done yet.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('takes a press beside the box, on as much as a finger needs', async ({ args, canvas, userEvent }) => {
  const box = canvas.getByRole('checkbox');
  const target = box.closest('label');

  await expect(target?.getBoundingClientRect().toJSON()).toMatchObject({
    height: 44,
    width: 44,
  });
  await userEvent.click(box);
  await expect(args.onPress).toHaveBeenCalledOnce();
});

/**
 * Done.
 */
export const Ticked = meta.story({
  args: {
    isChecked: true,
    name: 'Not merged after all: The basket keeps its bread',
  },
  tags: ['picture'],
});
