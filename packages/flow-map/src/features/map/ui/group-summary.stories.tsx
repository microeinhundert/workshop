import { Array, Option } from 'effect';
import { expect } from 'storybook/test';

import { EXAMPLE_GROUP } from '#.storybook/example-map.ts';
import preview from '#.storybook/preview.ts';
import { GroupSummary } from '#src/features/map/ui/group-summary.tsx';

/**
 * What a group is for and how far it is, in words, as a bar and, at a press, step by step.
 *
 * @summary The head of a group. The bar shows in colour what the steps say in words.
 */
const meta = preview.meta({
  args: {
    group: EXAMPLE_GROUP,
  },
  component: GroupSummary,
  parameters: {
    layout: 'padded',
  },
  title: 'Map/Group',
});

/**
 * With its steps folded away.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * With its steps shown.
 */
export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Show 3 steps',
      }),
    );
  },
  tags: ['picture'],
});

Opened.test('says in words how far each of them is', async ({ canvas }) => {
  const items = canvas.getAllByRole('listitem');

  await expect(
    Array.map(items, ({ textContent }) => {
      return textContent;
    }),
  ).toEqual(['Done: Buy the flour', 'Goes on: Make the dough', 'To do: Heat the ovens']);
});

/**
 * Nobody counts how far it is.
 */
export const NoProgress = meta.story({
  args: {
    group: {
      ...EXAMPLE_GROUP,
      progress: Option.none(),
    },
  },
  name: 'No progress',
});
