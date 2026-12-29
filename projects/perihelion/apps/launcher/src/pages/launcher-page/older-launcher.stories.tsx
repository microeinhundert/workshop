import { expect } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * The two pages that only a newer Launcher helps out of. Over the buttons each says how far that one is, in the words
 * of the header's notice, and offers the restart as soon as it is ready, so that nobody has to look for a Launcher
 * somewhere else. That button joins behind the page's own one, which stays where it is.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a Stage of another version',
  },
  component: HeldLauncher,
  title: 'Screens/Older Launcher',
});

/**
 * The Stage and the Launcher do not speak the same language, so the Launcher closed it. No newer Launcher is known of
 * yet.
 */
export const OtherVersion = meta.story({
  args: {
    screen: 'a Stage of another version',
  },
  name: 'Other version',
  tags: ['picture'],
});

OtherVersion.test('fits the smallest window', SMALLEST_WINDOW, fits);

OtherVersion.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer Launcher is on its way.
 */
export const OtherVersionWhileArriving = meta.story({
  args: {
    screen: 'a Stage of another version while a newer Launcher arrives',
  },
  name: 'Other version, newer Launcher arriving',
});

OtherVersionWhileArriving.test('fits the smallest window', SMALLEST_WINDOW, fits);

OtherVersionWhileArriving.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer Launcher is there, and the restart is the step to take.
 */
export const OtherVersionWhileReady = meta.story({
  args: {
    screen: 'a Stage of another version while a newer Launcher is ready',
  },
  name: 'Other version, newer Launcher ready',
  tags: ['picture'],
});

OtherVersionWhileReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

OtherVersionWhileReady.test('fits the largest window', LARGEST_WINDOW, fits);

OtherVersionWhileReady.test('takes one press of the restart, and none while it is under way', async ({ canvas, userEvent }) => {
  const restart = canvas.getByRole('button', {
    name: 'Restart to update',
  });

  await expect(restart).toHaveAttribute('aria-disabled', 'false');
  await userEvent.click(restart);
  await expect(restart).toHaveAttribute('aria-disabled', 'true');
});

/**
 * No newer Launcher can come where this one lies, and the page says where to move it. Nothing over the buttons is
 * longer.
 */
export const OtherVersionNotReplaceable = meta.story({
  args: {
    screen: 'a Stage of another version in a Launcher that cannot be replaced',
  },
  name: 'Other version, Launcher not replaceable',
  tags: ['picture'],
});

OtherVersionNotReplaceable.test('fits the smallest window', SMALLEST_WINDOW, fits);

OtherVersionNotReplaceable.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Launcher can move to where a newer one comes, and the button behind the page's own one does it. Nothing over the
 * buttons is longer than these three lines.
 */
export const OtherVersionMovable = meta.story({
  args: {
    screen: 'a Stage of another version in a Launcher that can move',
  },
  name: 'Other version, Launcher movable',
  tags: ['picture'],
});

OtherVersionMovable.test('fits the smallest window', SMALLEST_WINDOW, fits);

OtherVersionMovable.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * Nothing to download fits.
 */
export const NoStageForThisComputer = meta.story({
  args: {
    screen: 'no Stage for this computer',
  },
  name: 'No Stage for this computer',
  tags: ['picture'],
});

NoStageForThisComputer.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoStageForThisComputer.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer Launcher that may find one is there.
 */
export const NoStageWhileReady = meta.story({
  args: {
    screen: 'no Stage for this computer while a newer Launcher is ready',
  },
  name: 'No Stage, newer Launcher ready',
  tags: ['picture'],
});

NoStageWhileReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoStageWhileReady.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The disk has too little room for the newer Launcher. It arrives by itself once there is enough.
 */
export const NoStageWhileWaiting = meta.story({
  args: {
    screen: 'no Stage for this computer while a newer Launcher waits for room',
  },
  name: 'No Stage, newer Launcher waiting for room',
});

NoStageWhileWaiting.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoStageWhileWaiting.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer Launcher did not work, so this one came back.
 */
export const NoStageAfterSetAside = meta.story({
  args: {
    screen: 'no Stage for this computer after a newer Launcher was set aside',
  },
  name: 'No Stage, newer Launcher set aside',
  tags: ['picture'],
});

NoStageAfterSetAside.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoStageAfterSetAside.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * A build that never finds a newer Launcher names who has one.
 */
export const NoStageWithoutUpdates = meta.story({
  args: {
    screen: 'no Stage for this computer in a build that does not update itself',
  },
  name: 'No Stage, no updates',
});

NoStageWithoutUpdates.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoStageWithoutUpdates.test('fits the largest window', LARGEST_WINDOW, fits);
