import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground, HIGHER_CONTRAST } from '#.storybook/surroundings.tsx';
import { Rule } from '#src/shared/ui/rule.tsx';

/**
 * The line between what a page is about and what it says of that.
 *
 * A page has one, below its title. Anything else is told apart by
 * the space around it: a second line would make both say less.
 *
 * @summary Parts what a page is about from what it says of that, once on a page; anywhere else, take space.
 */
const meta = preview.meta({
  component: Rule,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Rule',
});

/**
 * As wide as what it divides.
 */
export const Line = meta.story({
  tags: ['picture'],
});

Line.test('is as bright as text in higher contrast', HIGHER_CONTRAST, async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getByRole('separator')).borderBlockStartColor).toBe('rgb(246, 243, 238)');
});
