import { expect, within } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import { DETAILS } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { fits, pressing, SCREEN_META, withoutStageTime } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * What the Launcher says of a press that did not work. The story presses the button itself, as a person would.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a ready Stage that is gone',
  },
  component: HeldLauncher,
  title: 'Screens/Refusals',
});

/**
 * The Stage was removed since. What became of the press takes the place of the sentences, and nothing else moves.
 */
export const ReadyButGone = meta.story({
  args: {
    screen: 'a ready Stage that is gone',
  },
  name: 'Ready but gone',
  tags: ['picture'],
});

ReadyButGone.test('fits the smallest window', SMALLEST_WINDOW, fits);

ReadyButGone.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same after the Stage has closed, beside the longest title of a poster.
 */
export const ClosedAndGone = meta.story({
  args: {
    screen: 'a closed Stage that is gone',
  },
  name: 'Closed and gone',
});

ClosedAndGone.test('fits the smallest window', SMALLEST_WINDOW, fits);

ClosedAndGone.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same on a page, where it stands beside the button.
 */
export const FailedAndGone = meta.story({
  args: {
    screen: 'a failure whose Stage is gone',
  },
  name: 'Failed and gone',
});

FailedAndGone.test('fits the smallest window', SMALLEST_WINDOW, fits);

FailedAndGone.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage does not take a pause, and the Show plays on.
 */
export const RefusedPause = meta.story({
  args: {
    screen: 'a refused pause',
  },
  name: 'Refused pause',
});

RefusedPause.test('fits the smallest window', SMALLEST_WINDOW, fits);

RefusedPause.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage does not take the answer to its warning. Nothing
 * is wider than these two buttons and what stands beside them.
 */
export const RefusedAnswer = meta.story({
  args: {
    screen: 'a refused answer to the warning',
  },
  name: 'Refused answer',
  tags: ['picture'],
});

RefusedAnswer.test('fits the smallest window', SMALLEST_WINDOW, fits);

RefusedAnswer.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * Nobody knows whether the Stage skips its Opening, since its answer never came. The words hold either way, and go once
 * the Stage tells that it does something else. Nothing on a poster is wider than its three buttons.
 */
export const SkipWithoutAnswer = meta.story({
  args: {
    screen: 'a skip without an answer',
  },
  name: 'Skip without an answer',
});

SkipWithoutAnswer.test('fits the smallest window', SMALLEST_WINDOW, fits);

SkipWithoutAnswer.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage does not start its Show. The longest names there may be stay in their fields for the next try.
 */
export const RefusedShow = meta.story({
  args: {
    screen: 'a refused start of the longest names',
  },
  name: 'Refused Show',
});

RefusedShow.test('fits the smallest window', SMALLEST_WINDOW, fits);

RefusedShow.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage has taken the start, and tells of no Show in the time it has. The button takes the next press again.
 */
export const LateShow = meta.story({
  args: {
    screen: 'a Show to be started',
  },
  name: 'Late Show',
  play: withoutStageTime(
    pressing({
      button: 'Start the Show',
      shown: 'The Stage hasn’t started the Show. Try again,',
    }),
  ),
  render: ({ screen }) => {
    return <HeldLauncher isStartTaken key={screen} screen={screen} />;
  },
});

LateShow.test('can be started again', async ({ canvas }) => {
  await expect(
    canvas.getByRole('button', {
      name: 'Start the Show',
    }),
  ).not.toHaveAttribute('aria-disabled', 'true');
});

LateShow.test('fits the smallest window', SMALLEST_WINDOW, fits);

LateShow.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Opening is turned off, but that cannot be saved. It stays off until the Launcher is closed.
 */
export const UnkeptOpening = meta.story({
  args: {
    screen: 'an Opening whose choice could not be kept',
  },
  name: 'Unkept Opening',
  tags: ['picture'],
});

UnkeptOpening.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnkeptOpening.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer Launcher that was ready can no longer be opened, on a page that only such a one helps out of.
 */
export const RefusedRestart = meta.story({
  args: {
    screen: 'a refused restart',
  },
  name: 'Refused restart',
  tags: ['picture'],
});

RefusedRestart.test('fits the smallest window', SMALLEST_WINDOW, fits);

RefusedRestart.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same from the notice, where the button stands: what became of the
 * press is said right above it, and the screen below stays as it is.
 */
export const RefusedRestartInTheNotice = meta.story({
  args: {
    screen: 'a refused restart beside a ready Stage',
  },
  name: 'Refused restart in the notice',
  tags: ['picture'],
});

RefusedRestartInTheNotice.test('is said in the notice alone', async ({ canvas }) => {
  await expect(
    within(canvas.getByRole('group', DETAILS)).getByRole('group', {
      name: 'The new Launcher can’t open now. It tries again at the next start.',
    }),
  ).toBeVisible();
  await expect(canvas.getAllByText('It tries again at the next start.')).toHaveLength(1);
  await expect(canvas.getByText('You play the Show from here.')).toBeVisible();
});

RefusedRestartInTheNotice.test('fits the smallest window', SMALLEST_WINDOW, fits);

RefusedRestartInTheNotice.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The start in the header of the question is refused, and said where the question has its note.
 */
export const AskedWhileGone = meta.story({
  args: {
    screen: 'the question while the Stage is gone',
  },
  name: 'Asked while gone',
});

AskedWhileGone.test('fits the smallest window', SMALLEST_WINDOW, fits);

AskedWhileGone.test('fits the largest window', LARGEST_WINDOW, fits);
