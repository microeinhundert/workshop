import { EXAMPLE_PULL_REQUEST } from '#.storybook/github-examples.ts';
import preview from '#.storybook/preview.ts';
import { ActionLink } from '#src/shared/ui/action-link.tsx';

/**
 * A link for the next thing to do with what stands beside it.
 *
 * @summary Leads to where the owner acts. What only gives more to read is a Reference list.
 */
const meta = preview.meta({
  args: {
    children: 'Open 34',
    href: EXAMPLE_PULL_REQUEST.url,
    name: 'Open 34, the pull request of: The basket keeps its bread',
  },
  component: ActionLink,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Action link',
});

/**
 * As it stands beside an entry.
 */
export const Main = meta.story({
  tags: ['picture'],
});
