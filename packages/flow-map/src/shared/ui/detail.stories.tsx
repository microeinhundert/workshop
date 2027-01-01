import preview from '#.storybook/preview.ts';
import { Detail } from '#src/shared/ui/detail.tsx';

/**
 * A sentence under the name of an entry.
 *
 * @summary Explains what stands over it. What must be read first is the name.
 */
const meta = preview.meta({
  args: {
    children: 'Two loaves of one name can differ by half, so the price of a loaf alone would mislead whoever compares them. The scales in the shop give the weight, and the page shows the price of a hundred grams beside it.',
  },
  component: Detail,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Detail',
});

/**
 * As wide as a line can be read well.
 */
export const Main = meta.story({
  tags: ['picture'],
});
