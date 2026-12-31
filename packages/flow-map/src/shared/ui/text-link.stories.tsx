import preview from '#.storybook/preview.ts';
import { TextLink } from '#src/shared/ui/text-link.tsx';

/**
 * A link inside of a text.
 *
 * @summary Leads to another page from the middle of a text. What does something here is a button.
 */
const meta = preview.meta({
  args: {
    children: 'The order of the day',
    url: 'https://example.com/pages/12',
  },
  component: TextLink,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Text link',
});

/**
 * As it stands in a text.
 */
export const Main = meta.story({
  tags: ['picture'],
});
