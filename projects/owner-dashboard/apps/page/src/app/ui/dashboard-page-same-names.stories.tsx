import { Stream } from 'effect';
import { expect, waitFor } from 'storybook/test';

import { EXAMPLE_DOCUMENTS } from '#.storybook/example-documents.ts';
import { ExamplePage } from '#.storybook/example-page.tsx';
import preview from '#.storybook/preview.ts';

/**
 * The whole page where a merge and a task are stored under one ID, each in its own collection.
 *
 * @summary Shows that neither hides the other.
 */
const meta = preview.meta({
  args: {
    documents: {
      ...EXAMPLE_DOCUMENTS,
      merges: {
        basket: {
          pullRequest: 34,
          state: 'ready',
          title: 'The basket keeps its bread',
        },
        oven: {
          after: 'basket',
          pullRequest: 36,
          state: 'waiting',
          title: 'The oven is hot',
        },
      },
      tasks: {
        basket: {
          group: 'now',
          title: 'Choose a basket',
        },
        oven: {
          title: 'Clean the oven',
        },
      },
    },
    moments: Stream.never,
    refusesChanges: false,
  },
  component: ExamplePage,
  globals: {
    viewport: {
      value: 'wholeLarge',
    },
  },
  play: async ({ canvas }) => {
    await waitFor(async () => {
      await expect(canvas.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    });
  },
  tags: ['!autodocs'],
  title: 'Page/Same names',
});

/**
 * One merge at the top and another on the map, each with a task of its ID.
 */
export const Main = meta.story();

Main.test('shows the tasks beside the merges', async ({ canvas }) => {
  await expect(canvas.getByText('Choose a basket')).toBeVisible();
  await expect(canvas.getByText('Clean the oven')).toBeVisible();
});
