import { expect } from 'storybook/test';

import { placeOfWords } from '#.storybook/place-of-words.ts';
import preview from '#.storybook/preview.ts';
import { Ground, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Title } from '#src/shared/ui/title.tsx';

/**
 * What a screen is about, in the largest step of type. There is one on every screen.
 *
 * - A page has it in two lines of about one length, a poster in one.
 * - `warning` is for the flash warning alone. A failure is no warning: its title is plain.
 * - It takes the focus as a screen comes, so that a screen reader reads
 *   the screen. It shows no frame then, since there is nothing to press.
 *
 * @summary Names what a screen is about, once on every screen; the sentence that explains it is the lead.
 */
const meta = preview.meta({
  args: {
    children: <Lines lines={['There isn’t', 'enough space']} />,
    describedBy: 'words',
    titleRef: null,
    tone: 'plain',
  },
  component: Title,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
          <p hidden id="words">
            The words the title is described by.
          </p>
        </Ground>
      );
    },
  ],
  title: 'Parts/Title',
});

/**
 * On a page, in two lines.
 */
export const Plain = meta.story();

/**
 * The flash warning, and nothing else.
 */
export const Warning = meta.story({
  args: {
    children: <Lines lines={['This Show has', 'flashing lights']} />,
    tone: 'warning',
  },
  tags: ['picture'],
});

/**
 * On a poster, in one line: the longest there is.
 */
export const Longest = meta.story({
  args: {
    children: 'The Stage is no longer running',
  },
});

Longest.test('stays inside the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const { left, right } = placeOfWords(canvas.getByRole('heading'));

  await expect(left).toBeGreaterThan(0);
  await expect(right).toBeLessThanOrEqual(960 - left);
});
