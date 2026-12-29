import { Array, Function } from 'effect';
import { expect, type screen, userEvent } from 'storybook/test';

import { CrossingHeader } from '#.storybook/crossing-header.tsx';
import preview from '#.storybook/preview.ts';
import { EmptyWindow, REDUCED_MOTION, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { Figure } from '#src/shared/ui/figure.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';
import { Status } from '#src/shared/ui/status.tsx';

/**
 * The line that opens the page about reports.
 */
const LINK = <ButtonCommand buttonRef={null} isBusy={false} label="Reports are off" look="quiet" onPress={Function.constVoid} size="small" />;

/**
 * What holds on every screen, in its longest words.
 */
const NOTICE = (
  <Notice
    copy={() => {
      return Promise.resolve();
    }}
    label="New Stage"
    light="passing"
    news={[]}
    parts={[
      {
        action: null,
        details: ['Stage 10.21.30 has arrived.', 'The Launcher is unpacking it.'],
        key: 'stage-unpacking',
        refusal: [],
      },
    ]}
    phase="stage-unpacking"
    value="unpacking"
    versions={['Launcher 10.20.30', 'Stage 10.20.30']}
  />
);

/**
 * The step on from what goes on.
 */
const STEP = <ButtonCommand buttonRef={null} isBusy={false} label="Start it again" look="other" onPress={Function.constVoid} size="small" />;

/**
 * The strip at the upper edge of the window, beside the window's own buttons. It has no line below it: the space to
 * what is read says that they are two things.
 *
 * - At its left stands what goes on, with the step on from there: only while a page about something else is shown.
 * - At its right stands what holds on every screen, and beside it the way to a page of its own: only while no such page
 *   is shown. Where that way is not there, what holds on every screen stands at the edge, and it glides there and back.
 * - It does not grow with the window, as little as the window's own buttons do.
 *
 * @summary Keeps what goes on elsewhere, or the way to a page of its own, within reach over every screen.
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

/**
 * To the page about reports and back. What holds on every screen takes the edge once the way to the page is gone, and
 * makes room for it again.
 */
export const ThereAndBack = meta.story({
  name: 'There and back',
  render: ({ notice }) => {
    return <CrossingHeader notice={notice} />;
  },
});

/**
 * What finds a button of the header in a story.
 */
type HeaderCanvas = Pick<typeof screen, 'findByRole'>;

/**
 * Where a button of the header ends, once it is there.
 */
const endOf = async (canvas: HeaderCanvas, name: string) => {
  const button = await canvas.findByRole('button', {
    name,
  });

  return button.getBoundingClientRect().right;
};

/**
 * Waits until everything in the header stands still, but for the light that passes without end.
 */
const settled = async () => {
  const movements = Array.filter(document.getAnimations(), ({ effect }) => {
    return effect?.getComputedTiming().iterations === 1;
  });

  await Promise.all(
    Array.map(movements, ({ finished }) => {
      return finished;
    }),
  );
};

/**
 * Presses a button of the header, and waits for the one that takes its place.
 */
const cross = async (canvas: HeaderCanvas, pressed: string, next: string) => {
  const button = await canvas.findByRole('button', {
    name: pressed,
  });

  await userEvent.click(button);
  await canvas.findByRole('button', {
    name: next,
  });
};

ThereAndBack.test('glides to the edge as the link goes', async ({ canvas }) => {
  await settled();
  const edge = await endOf(canvas, 'Reports are off');

  await cross(canvas, 'Reports are off', 'Close');
  const underway = await endOf(canvas, 'New Stage unpacking');

  await settled();
  const end = await endOf(canvas, 'New Stage unpacking');

  await expect(underway).toBeLessThan(edge);
  await expect(end).toBeCloseTo(edge, 0);
});

ThereAndBack.test('makes room as the link comes back', async ({ canvas }) => {
  await settled();
  const beside = await endOf(canvas, 'New Stage unpacking');

  await cross(canvas, 'Reports are off', 'Close');
  await settled();
  await cross(canvas, 'Close', 'Reports are off');
  const underway = await endOf(canvas, 'New Stage unpacking');

  await settled();
  const end = await endOf(canvas, 'New Stage unpacking');

  await expect(underway).toBeGreaterThan(beside);
  await expect(end).toBeCloseTo(beside, 0);
});

ThereAndBack.test('stands at the edge at once where less motion is asked for', REDUCED_MOTION, async ({ canvas }) => {
  const edge = await endOf(canvas, 'Reports are off');

  await cross(canvas, 'Reports are off', 'Close');
  const end = await endOf(canvas, 'New Stage unpacking');

  await expect(end).toBeCloseTo(edge, 0);
});
