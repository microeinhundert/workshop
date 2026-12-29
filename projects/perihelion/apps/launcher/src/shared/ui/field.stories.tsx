import { Option } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Field } from '#src/shared/ui/field.tsx';

/**
 * What a control has round it: its label over it, and one line below it. A text field and a switch bring it with them,
 * so a page never uses it by itself: it is for a new kind of control.
 *
 * - The control has the name the label is for, and is described by the line below it.
 * - The label, the control and the line are one thing, nearer to each other than to anything else.
 *
 * @summary Puts a label over a control and one line below it, for a new kind of control; a page takes the text field.
 */
const meta = preview.meta({
  args: {
    children: <input aria-describedby="story-help" defaultValue="0:30" id="story-control" type="text" />,
    controlAnchor: 'story-control',
    fault: Option.none(),
    help: 'In minutes and seconds.',
    helpAnchor: 'story-help',
    isDisabled: false,
    label: 'Begin at',
  },
  component: Field,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Field',
});

/**
 * Round a control of the browser's own.
 */
export const Helping = meta.story();

Helping.test('names and describes its control', async ({ canvas }) => {
  await expect(
    canvas.getByRole('textbox', {
      name: 'Begin at',
    }),
  ).toHaveAccessibleDescription('In minutes and seconds.');
});

/**
 * What is wrong stands where the help was, on the same line.
 */
export const Faulty = meta.story({
  args: {
    fault: Option.some('Write it as 0:30.'),
  },
});

Faulty.test('describes its control by what is wrong alone', async ({ canvas }) => {
  await expect(canvas.getByRole('textbox')).toHaveAccessibleDescription('Write it as 0:30.');
  await expect(canvas.queryByText('In minutes and seconds.')).not.toBeInTheDocument();
});

/**
 * Its control takes nothing just now, so the label steps back. Both sentences can still be read.
 */
export const Disabled = meta.story({
  args: {
    children: <input aria-describedby="story-help" defaultValue="0:30" disabled id="story-control" type="text" />,
    isDisabled: true,
  },
});
