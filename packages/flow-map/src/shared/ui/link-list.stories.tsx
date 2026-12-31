import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { LinkList } from '#src/shared/ui/link-list.tsx';

/**
 * Links in one line of text.
 *
 * @summary Lists where a sentence leads.
 */
const meta = preview.meta({
  args: {
    links: [
      {
        label: 'Page 12',
        url: 'https://example.com/12',
      },
      {
        label: 'Page 34: how the oven is heated',
        url: 'https://example.com/34',
      },
    ],
  },
  component: LinkList,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Link list',
});

/**
 * Two links, with a comma between them.
 */
export const Main = meta.story();

Main.test('puts a comma between two links and none at the ends', async ({ canvasElement }) => {
  await expect(canvasElement).toHaveTextContent(/^Page 12, Page 34: how the oven is heated$/u);
});
