import { Array } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { TitledEntryList } from '#src/shared/ui/entry-list.tsx';
import { Entry } from '#src/shared/ui/entry.tsx';

/**
 * Three entries that have nothing but a name.
 */
const ENTRIES = Array.map(['Pictures of cakes', 'Opening hours', 'A receipt by mail'], (name) => {
  return <Entry action={null} key={name} level={4} mark={null} name={name} state="open" />;
});

/**
 * A group of entries inside a part of the page.
 *
 * @summary Entries under a title of their own. A list that grows for weeks is a Shortened list.
 */
const meta = preview.meta({
  args: {
    entries: ENTRIES,
    isOrdered: true,
    title: 'Later, in this order',
  },
  component: TitledEntryList,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Entry list',
});

/**
 * One entry after another.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * Without an entry there is no title either.
 */
export const Empty = meta.story({
  args: {
    entries: [],
  },
  tags: ['!autodocs'],
});

Empty.test('shows nothing', async ({ canvas }) => {
  await expect(canvas.queryByRole('heading')).toBeNull();
});
