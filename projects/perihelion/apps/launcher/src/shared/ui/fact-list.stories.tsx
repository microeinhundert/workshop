import { Array, Option } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { FactList } from '#src/shared/ui/fact-list.tsx';

/**
 * The facts of a page beside each other: one to four of them, each in a column of even steps, so that the third begins
 * where the title's neighbour does.
 *
 * - The caption says what the facts are about, where they do not say so themselves. It is what a screen reader calls
 *   the list, too.
 * - One or two facts have the room of four. More than four are a sign that the page wants to say too much.
 */
const meta = preview.meta({
  args: {
    caption: Option.some('What a report holds:'),
    facts: [
      ['What went wrong and', 'where in the code'],
      ['What came', 'before it'],
      ['How long', 'things took'],
      ['Your Mac’s chip, memory', 'and macOS version'],
    ],
  },
  component: FactList,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Fact list',
});

/**
 * Four facts below what they are about.
 */
export const Four = meta.story({
  tags: ['picture'],
});

Four.test('is called by its caption', async ({ canvas }) => {
  const list = canvas.getByRole('list', {
    name: 'What a report holds:',
  });

  await expect(list.children).toHaveLength(4);
});

Four.test('keeps its columns apart in the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const tops = Array.map(canvas.getAllByRole('listitem'), (fact) => {
    return fact.getBoundingClientRect().top;
  });

  await expect(Array.dedupe(tops)).toHaveLength(1);
  await expect(document.documentElement.scrollWidth).toBe(960);
});

/**
 * Two facts that speak for themselves, the longest there are.
 */
export const Two = meta.story({
  args: {
    caption: Option.none(),
    facts: [['Strobes flash across the whole Hall, up to 3 times a second.'], ['Softened, the strobes only glow.', 'That lowers the risk, but doesn’t remove it.']],
  },
});

/**
 * One fact.
 */
export const One = meta.story({
  args: {
    caption: Option.none(),
    facts: [['Close the other Stage, then start this one.']],
  },
});
