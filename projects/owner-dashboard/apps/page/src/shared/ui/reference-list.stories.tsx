import { EXAMPLE_ISSUE, EXAMPLE_PULL_REQUEST } from '#.storybook/github-examples.ts';
import preview from '#.storybook/preview.ts';
import { ReferenceList } from '#src/shared/ui/reference-list.tsx';

/**
 * Where to read more. Each link says what it leads to, never "here".
 *
 * @summary Links to issues and pull requests on one line.
 */
const meta = preview.meta({
  args: {
    references: [EXAMPLE_ISSUE, EXAMPLE_PULL_REQUEST],
  },
  component: ReferenceList,
  title: 'Parts/Reference list',
});

/**
 * Two of them, with a comma between.
 */
export const Main = meta.story({
  tags: ['picture'],
});
