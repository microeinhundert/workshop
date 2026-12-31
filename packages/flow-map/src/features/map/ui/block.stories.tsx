import { Option } from 'effect';
import { expect } from 'storybook/test';

import { ACTIVE_BLOCK, OPEN_BLOCK } from '#.storybook/example-map.ts';
import preview from '#.storybook/preview.ts';
import { Block } from '#src/features/map/ui/block.tsx';

/**
 * One piece of work: what is done there and for how long, or its title alone.
 *
 * @summary One piece of work. What has to happen after it is an attachment.
 */
const meta = preview.meta({
  args: {
    block: ACTIVE_BLOCK,
    isDrawn: true,
  },
  component: Block,
  title: 'Map/Block',
});

/**
 * It goes on now.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * Not begun yet.
 */
export const Open = meta.story({
  args: {
    block: {
      ...OPEN_BLOCK,
      details: ['As soon as the wood is there.'],
    },
  },
  tags: ['picture'],
});

/**
 * Something is wrong with it.
 */
export const Warning = meta.story({
  args: {
    block: {
      ...ACTIVE_BLOCK,
      warning: Option.some('Takes much longer than usual'),
    },
  },
  tags: ['picture'],
});

/**
 * No line shows where it leads, so its words do.
 */
export const LeadsTo = meta.story({
  args: {
    isDrawn: false,
  },
  name: 'Leads to',
  tags: ['picture'],
});

LeadsTo.test('says it in words', async ({ canvas }) => {
  await expect(canvas.getByText('Leads to: Heat the ovens')).toBeVisible();
});

/**
 * With nothing but a title.
 */
export const TitleAlone = meta.story({
  args: {
    block: {
      ...OPEN_BLOCK,
      links: [],
    },
  },
  name: 'Title alone',
});
