import { Stream } from 'effect';
import { expect, waitFor } from 'storybook/test';

import { EXAMPLE_DOCUMENTS } from '#.storybook/example-documents.ts';
import { ExamplePage } from '#.storybook/example-page.tsx';
import preview from '#.storybook/preview.ts';

/**
 * Ends in a word that no line of a phone can hold.
 */
const LONG_TEXT = 'The basket keeps every bread that somebody chose at the counter, for the Bestellannahmeschlusszeitenverschiebungsankündigungsformular';

/**
 * The whole page over texts as long as nobody should write them.
 *
 * @summary Shows that no text makes the page wider than the screen.
 */
const meta = preview.meta({
  args: {
    documents: {
      ...EXAMPLE_DOCUMENTS,
      merges: {
        orders: {
          pullRequest: 34,
          state: 'ready',
          title: LONG_TEXT,
          why: LONG_TEXT,
        },
      },
      tasks: {
        oven: {
          group: 'any',
          title: LONG_TEXT,
          why: LONG_TEXT,
        },
      },
    },
    moments: Stream.never,
    refusesChanges: false,
  },
  component: ExamplePage,
  play: async ({ canvas }) => {
    await waitFor(async () => {
      await expect(canvas.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    });
  },
  title: 'Page/Long texts',
});

/**
 * On the narrowest phone, where the least fits on a line.
 */
export const Main = meta.story({
  globals: {
    viewport: {
      value: 'wholeNarrow',
    },
  },
});

Main.test('is no wider than the screen', async ({ canvas }) => {
  const page = canvas.getByRole('main').ownerDocument.documentElement;
  await expect(page.scrollWidth).toBe(page.clientWidth);
});
