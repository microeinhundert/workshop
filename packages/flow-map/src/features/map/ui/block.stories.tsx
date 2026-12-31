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
  parameters: {
    layout: 'padded',
  },
  title: 'Map/Block',
});

/**
 * It goes on now.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * The empty room between two parts of a block, one above the other.
 */
const roomBetween = (upper: HTMLElement, lower: HTMLElement) => {
  return Math.round(lower.getBoundingClientRect().top - upper.getBoundingClientRect().bottom);
};

Main.test('keeps its groups further apart than the lines of one', async ({ canvas }) => {
  const status = canvas.getByText('In the kitchen since 05:10');
  const title = canvas.getByRole('heading');
  const lead = canvas.getByText('Kneading the dough for a hundred loaves.');
  const next = canvas.getByText('Then: the rolls');
  const time = canvas.getByText('25 min so far, usual is 40 min.');
  const mark = canvas.getByRole('link');

  await expect([roomBetween(title, lead), roomBetween(next, time)]).toEqual([4, 4]);
  await expect([roomBetween(status, title), roomBetween(lead, next), roomBetween(time, mark)]).toEqual([12, 12, 12]);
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

Open.test('has its note under its title, and its mark beside it', async ({ canvas }) => {
  const title = canvas.getByRole('heading').getBoundingClientRect();
  const note = canvas.getByText('As soon as the wood is there.').getBoundingClientRect();
  const mark = canvas.getByRole('link').getBoundingClientRect();

  await expect([note.left, Math.round(note.top - title.bottom)]).toEqual([title.left, 4]);
  await expect(mark.top + mark.height / 2).toBeCloseTo(title.top + title.height / 2, 0);
  await expect(mark.left).toBeGreaterThan(title.right);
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
