import { Function } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { Button } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';
import { Status } from '#src/shared/ui/status.tsx';

/**
 * The line that opens the page about reports.
 */
const LINK = <Button buttonRef={null} isBusy={false} label="Reports are off" look="quiet" onPress={Function.constVoid} size="small" />;

/**
 * What holds on every screen, in its longest words.
 */
const NOTICE = <Notice details={['Version 10.21.30 has arrived.', 'The Launcher is unpacking it.']} label="New Stage" light="passing" news="" phase="unpacking" value="unpacking" />;

/**
 * The step on from what goes on.
 */
const STEP = <Button buttonRef={null} isBusy={false} label="Start it again" look="other" onPress={Function.constVoid} size="small" />;

/**
 * The strip at the upper edge of the window, beside the window's own buttons. It has no line below it: the space to
 * what is read says that they are two things.
 *
 * - At its left stands what goes on, with the step on from there: only while a page about something else is shown.
 * - At its right stands what holds on every screen, and beside it the way to a page of its own: only while no such page
 *   is. Its place is kept, so that what holds on every screen never moves.
 * - It does not grow with the window, as little as the window's own buttons do.
 */
const meta = preview.meta({
  args: {
    link: false,
    notice: NOTICE,
    status: <Status figure={<Figure isDecorative={false} part={0.42} text="42 %" />} text="Downloading the Stage" />,
    step: null,
  },
  component: Header,
  decorators: [
    (Story) => {
      return (
        <EmptyWindow>
          <Story />
        </EmptyWindow>
      );
    },
  ],
  title: 'Parts/Header',
});

/**
 * What goes on while the page about reports is shown.
 */
export const WithStatus = meta.story();

/**
 * What goes on, in its longest words, and the step on from there.
 */
export const WithStep = meta.story({
  args: {
    status: <Status figure={null} text="The Stage is no longer running" />,
    step: STEP,
  },
  name: 'With step',
  tags: ['picture'],
});

WithStep.test('keeps its words and the step apart in the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const words = canvas.getByText('The Stage is no longer running').getBoundingClientRect();

  const step = canvas
    .getByRole('button', {
      name: 'Start it again',
    })
    .getBoundingClientRect();

  await expect(step.left - words.right).toBeCloseTo(16, 0);
});

/**
 * The way to the page about reports, at the other end.
 */
export const WithLink = meta.story({
  args: {
    link: LINK,
    status: null,
  },
  name: 'With link',
});
