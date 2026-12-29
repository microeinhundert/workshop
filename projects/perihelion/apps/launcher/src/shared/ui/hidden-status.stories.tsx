import { Option } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { HiddenStatus } from '#src/shared/ui/hidden-status.tsx';

/**
 * What a screen reader is told of a change it would not read by itself, where the
 * words stand in sight in another place. It cannot be seen, so these stories look
 * empty: read them in the panel of the accessibility checks, or with a screen reader.
 *
 * - It is on the page before there is anything to say, and stays.
 * - Its words are those in sight, not others.
 * - Where the words themselves are to be read out as they come, use a note.
 *
 * @summary Tells a screen reader of a change whose words stand in sight elsewhere; words read as they come are a note.
 */
const meta = preview.meta({
  args: {
    telling: 0,
    words: Option.some('Shorten it by 60 characters.'),
  },
  component: HiddenStatus,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <p>Only a screen reader finds the words on this page.</p>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Hidden status',
});

/**
 * Something has changed.
 */
export const Telling = meta.story();

Telling.test('says it', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toHaveTextContent('Shorten it by 60 characters.');
});

/**
 * There is nothing to say.
 */
export const Silent = meta.story({
  args: {
    words: Option.none(),
  },
});

Silent.test('is there all the same', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
});
