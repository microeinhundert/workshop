import { expect, fn } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';

/**
 * What the button of these stories is called.
 */
const START = {
  name: 'Start the Stage',
};

/**
 * The main step of a screen, in the place a screen gives it, whose size it takes its own from. A story says where it is
 * another one.
 */
const meta = preview.meta({
  args: {
    isBusy: false,
    label: START.name,
    look: 'main',
    onPress: fn<() => void>(),
  },
  component: ActionButton,
  decorators: [
    (Story) => {
      return (
        <main>
          <div className="panel">
            <div className="panel-controls">
              <Story />
            </div>
          </div>
        </main>
      );
    },
  ],
  parameters: {
    layout: 'fullscreen',
  },
});

/**
 * The step a screen is there for.
 */
export const Main = meta.story();

Main.test('tells of a press', async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button', START));
  await expect(args.onPress).toHaveBeenCalledOnce();
});

/**
 * Another step beside the main one.
 */
export const Other = meta.story({
  args: {
    label: 'Remove the Stage',
    look: 'other',
  },
});

/**
 * While its command is under way: it keeps its place, and takes no press.
 */
export const Busy = meta.story({
  args: {
    isBusy: true,
  },
});

Busy.test('takes no press but keeps the focus', async ({ args, canvas, userEvent }) => {
  const button = canvas.getByRole('button', START);

  await userEvent.click(button);
  await expect(button).toHaveFocus();
  await expect(args.onPress).not.toHaveBeenCalled();
});
