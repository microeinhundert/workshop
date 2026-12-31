import { Array } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { ShortenedList } from '#src/shared/ui/shortened-list.tsx';

/**
 * As many entries as asked for.
 */
const entriesOf = (count: number) => {
  return Array.makeBy(count, (index) => {
    return <li key={index}>{`Entry ${index + 1}`}</li>;
  });
};

/**
 * A list that grows for weeks and is read from its top.
 *
 * @summary Shows the newest five entries and folds away the others.
 */
const meta = preview.meta({
  args: {
    entries: entriesOf(7),
  },
  component: ShortenedList,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Shortened list',
});

/**
 * More than five: the others open at a press.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('shows five, and the others at a press', async ({ canvas, userEvent }) => {
  await expect(canvas.getAllByRole('listitem')).toHaveLength(5);
  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Show earlier',
    }),
  );
  await expect(canvas.getAllByRole('listitem')).toHaveLength(7);
});

/**
 * Five: nothing is folded away, so there is nothing to press.
 */
export const NothingEarlier = meta.story({
  args: {
    entries: entriesOf(5),
  },
  name: 'Nothing earlier',
});
