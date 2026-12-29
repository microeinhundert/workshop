import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { ButtonLink } from '#src/shared/ui/button-link.tsx';

/**
 * The main button of a page that has no program behind it any more: it
 * loads another page, so it is a link and looks like the main button.
 *
 * Only the page that says the Launcher failed has one. Wherever the program still runs, take the button.
 *
 * @summary Leads to another page once the Launcher itself has failed; anywhere else, take the button.
 */
const meta = preview.meta({
  args: {
    href: '/',
    label: 'Show the Launcher again',
  },
  component: ButtonLink,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Button link',
});

/**
 * The way back to the Launcher.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('is a link that the keyboard reaches', async ({ canvas }) => {
  const link = canvas.getByRole('link', {
    name: 'Show the Launcher again',
  });

  await pressKeys('{Tab}');
  await expect(link).toHaveFocus();
  await expect(link).toHaveAttribute('href', '/');
  await expect(getComputedStyle(link).outlineStyle).toBe('solid');
});
