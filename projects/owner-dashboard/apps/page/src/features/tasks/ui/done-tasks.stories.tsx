import { expect, fn } from 'storybook/test';

import { AWNING, DONE } from '#.storybook/example-tasks.ts';
import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import { DoneTasks } from '#src/features/tasks/ui/done-tasks.tsx';

/**
 * What the owner has done. It stands under the log, since it is over.
 *
 * @summary The done tasks behind a press. What is still open stands in the Tasks section.
 */
const meta = preview.meta({
  args: {
    onChange: fn<() => void>(),
    tasks: [AWNING, DONE],
  },
  component: DoneTasks,
  decorators: [inBand],
  title: 'Sections/Done tasks',
});

/**
 * One of two tasks is done.
 */
export const Main = meta.story();

Main.test('shows the done one at a press, and opens it again', async ({ args, canvas, step, userEvent }) => {
  await step('A press shows it', async () => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Steps you have done (1)',
      }),
    );
    await expect(canvas.getByText('Order the card reader')).toBeVisible();
  });

  await step('its box opens it again', async () => {
    await userEvent.click(
      canvas.getByRole('checkbox', {
        name: 'Reopen: Order the card reader',
      }),
    );
    await expect(args.onChange).toHaveBeenCalledOnce();
  });
});

/**
 * Nothing is done yet, so there is nothing to press.
 */
export const NothingDone = meta.story({
  args: {
    tasks: [AWNING],
  },
  name: 'Nothing done',
  tags: ['!autodocs'],
});

NothingDone.test('shows nothing', async ({ canvas }) => {
  await expect(canvas.queryByRole('button')).toBeNull();
});
