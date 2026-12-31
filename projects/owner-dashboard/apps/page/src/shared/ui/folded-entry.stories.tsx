import { Detail } from '@microeinhundert/flow-map/parts';
import { constVoid } from 'effect/Function';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Check } from '#src/shared/ui/check.tsx';
import { FoldedEntry } from '#src/shared/ui/folded-entry.tsx';

import '#src/shared/ui/entry-list.css';

/**
 * Something in a list that nobody has to read now.
 *
 * @summary Says its name alone until it is opened. What waits for the owner now is an Entry.
 */
const meta = preview.meta({
  args: {
    children: <Detail>Ice cream needs a page of its own.</Detail>,
    mark: <Check isChecked={false} name="Mark done: Write the menu for the summer" onPress={constVoid} />,
    name: 'Write the menu for the summer',
    state: 'open',
  },
  component: FoldedEntry,
  decorators: [
    (Story) => {
      return (
        <ul className="entry-list">
          <Story />
        </ul>
      );
    },
  ],
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Folded entry',
});

/**
 * Closed.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('opens at a press on its name', async ({ canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Write the menu for the summer',
    }),
  );
  await expect(canvas.getByText('Ice cream needs a page of its own.')).toBeVisible();
});

Main.test('takes a mouse press on its name alone, not on the room beside it', async ({ canvas }) => {
  const pressed = canvas.getByRole('button').getBoundingClientRect();
  const row = canvas.getByRole('listitem').getBoundingClientRect();
  await expect(pressed.height).toBeLessThanOrEqual(24);
  await expect(pressed.right).toBeLessThan(row.right / 2);
});

/**
 * Done, with a name that takes more than one line.
 */
export const Done = meta.story({
  args: {
    mark: <Check isChecked name="Reopen: Write the menu for the summer" onPress={constVoid} />,
    name: 'Write the menu for the summer, with everything that is cold, and have it read by somebody who has never been here',
    state: 'done',
  },
  globals: {
    viewport: {
      value: 'small',
    },
  },
  tags: ['picture'],
});
