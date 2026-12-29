import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { FORCED_COLORS, Ground, Row } from '#.storybook/surroundings.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';

/**
 * A number that counts. It takes the type of what it stands in and the colour the light
 * in the name has at its part, so that a person sees that both tell of the same thing.
 *
 * - Its digits are of one width, so that nothing beside it moves while it counts.
 * - It is decorative where something beside it says the same to a screen reader, as the timeline does.
 * - A number that does not count, such as a version, is plain text.
 *
 * @summary Says how far something is, as a number that counts on by itself; a number that stays is plain text.
 */
const meta = preview.meta({
  args: {
    isDecorative: false,
    part: 0.42,
    text: '42 %',
  },
  component: Figure,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <div className="surroundings-display">
            <Story />
          </div>
        </Ground>
      );
    },
  ],
  title: 'Parts/Figure',
});

/**
 * In the middle of a download.
 */
export const Halfway = meta.story();

Halfway.test(
  'is plain text in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByText('42 %')).backgroundImage).toBe('none');
  },
);

/**
 * From the beginning to the end, in the colours the light goes through.
 */
export const Counting = meta.story({
  render: ({ isDecorative }) => {
    return (
      <Row>
        <Figure isDecorative={isDecorative} part={0} text="0 %" />
        <Figure isDecorative={isDecorative} part={0.25} text="25 %" />
        <Figure isDecorative={isDecorative} part={0.5} text="50 %" />
        <Figure isDecorative={isDecorative} part={0.75} text="75 %" />
        <Figure isDecorative={isDecorative} part={1} text="100 %" />
      </Row>
    );
  },
  tags: ['picture'],
});

/**
 * A moment of the Show, which the timeline says to a screen reader already.
 */
export const Moment = meta.story({
  args: {
    isDecorative: true,
    part: 0.36,
    text: '0:32',
  },
});
