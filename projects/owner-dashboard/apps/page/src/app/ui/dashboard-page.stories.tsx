import { Stream } from 'effect';
import { expect } from 'storybook/test';

import { DARK } from '#.storybook/dark.ts';
import { EXAMPLE_DOCUMENTS } from '#.storybook/example-documents.ts';
import { EXAMPLE_NOW } from '#.storybook/example-moments.ts';
import preview from '#.storybook/preview.ts';
import { layerInMemory } from '#.storybook/stored-documents.ts';
import { followedDashboard } from '#src/app/lib/followed-dashboard.ts';
import { DashboardPage } from '#src/app/ui/dashboard-page.tsx';

/**
 * The whole page over documents in memory.
 *
 * @summary The page itself: nothing else renders it.
 */
const meta = preview.meta({
  args: {
    changes: Stream.provide(followedDashboard, layerInMemory(Stream.make(EXAMPLE_DOCUMENTS))),
    now: EXAMPLE_NOW,
  },
  component: DashboardPage,
  title: 'Page',
});

/**
 * As its owner finds it on a morning of work.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('shows what is stored', async ({ canvas }) => {
  await expect(await canvas.findByText('The basket keeps its bread overnight.')).toBeVisible();
});

/**
 * On a phone, where a time stands over what happened.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'small',
    },
  },
  tags: ['picture'],
});

/**
 * In the dark, as the frame of the page asks for it.
 */
export const Dark = meta.story({
  ...DARK,
  tags: ['picture'],
});
