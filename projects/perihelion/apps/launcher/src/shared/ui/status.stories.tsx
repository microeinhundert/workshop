import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Status } from '#src/shared/ui/status.tsx';

/**
 * What goes on behind a page about something else, in one line of the header. It
 * has the words of the screen it stands for, so that a person knows it again.
 *
 * - It never breaks and never asks for anything: the step on from there stands beside it.
 * - The figure is outside of what a screen reader is told, or it would read out every percent.
 *
 * @summary Says what goes on behind a page about something else; what became of a press goes into a note.
 */
const meta = preview.meta({
  args: {
    figure: <Figure isDecorative={false} part={0.42} text="42 %" />,
    text: 'Downloading the Stage',
  },
  component: Status,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Status',
});

/**
 * Something whose end is known.
 */
export const WithFigure = meta.story({
  name: 'With figure',
  tags: ['picture'],
});

WithFigure.test('is told without its figure', async ({ canvas }) => {
  await expect(canvas.getByRole('status')).toHaveTextContent(/^Downloading the Stage$/u);
});

/**
 * Something that waits or takes as long as it takes, in the longest words there are.
 */
export const WordsAlone = meta.story({
  args: {
    figure: null,
    text: 'The Stage is no longer running',
  },
  name: 'Words alone',
});
