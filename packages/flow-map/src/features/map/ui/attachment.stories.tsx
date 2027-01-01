import { expect } from 'storybook/test';

import { LATER_ATTACHMENT } from '#.storybook/example-map.ts';
import preview from '#.storybook/preview.ts';
import { Attachment } from '#src/features/map/ui/attachment.tsx';

/**
 * What has to happen once a block is done.
 *
 * @summary Hangs on a block and says its title alone until it is opened. Work of its own is a block.
 */
const meta = preview.meta({
  args: {
    attachment: LATER_ATTACHMENT,
  },
  component: Attachment,
  parameters: {
    layout: 'padded',
  },
  title: 'Map/Attachment',
});

/**
 * Not due yet.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * Due now, and opened.
 */
export const Due = meta.story({
  args: {
    attachment: {
      ...LATER_ATTACHMENT,
      caption: 'To sign now',
      isDue: true,
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Taste the first loaf',
      }),
    );
  },
  tags: ['picture'],
});

Due.test('shows what was folded away', async ({ canvas }) => {
  await expect(canvas.getByText('Only the baker knows how it should taste.')).toBeVisible();
});
