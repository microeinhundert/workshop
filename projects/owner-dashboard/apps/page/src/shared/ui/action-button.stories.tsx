import { expect, fn } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';

/**
 * A button for one thing that can be done with what stands beside it.
 *
 * @summary Changes something at a press. What leads elsewhere is a link, and what opens and closes is a Folded.
 */
const meta = preview.meta({
  args: {
    children: 'Object',
    name: 'Object: Bread is shown by weight.',
    onPress: fn<() => void>(),
  },
  component: ActionButton,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Action button',
});

/**
 * As it stands beside an entry.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('tells of a press', async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button'));
  await expect(args.onPress).toHaveBeenCalledOnce();
});
