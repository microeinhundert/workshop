import { Option } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { HiddenProgress } from '#src/shared/ui/hidden-progress.tsx';

/**
 * What a screen reader reads of the work that the light in the name shows. It cannot be seen, so these stories look
 * empty: read them in the panel of the accessibility checks, or with a screen reader.
 *
 * - Every screen whose name shows work has one, with the words of its title.
 * - Leave the part out where nobody knows how long the work takes.
 *
 * @summary Tells a screen reader of work that only the light in the name shows; for a Show, take the timeline.
 */
const meta = preview.meta({
  args: {
    label: 'Downloading the Stage',
    part: Option.some(0.42),
  },
  component: HiddenProgress,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <p>Only a screen reader finds the progress on this page.</p>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Hidden progress',
});

/**
 * Work that is known to be so far.
 */
export const Known = meta.story();

Known.test('says how far it is', async ({ canvas }) => {
  const progress = canvas.getByRole('progressbar', {
    name: 'Downloading the Stage',
  });

  await expect(progress).toHaveAttribute('aria-valuetext', '42%');
});

/**
 * Work of unknown length.
 */
export const Unknown = meta.story({
  args: {
    label: 'Unpacking the Stage',
    part: Option.none(),
  },
});

Unknown.test('says only that it goes on', async ({ canvas }) => {
  await expect(canvas.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
});
