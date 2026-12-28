import { expect } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import { coversNameAlone, DETAILS, DETAILS_OVER_LEAD, openNotice } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * What a newer Launcher looks like as it arrives, with what there is to know of it open. It has the place that says how
 * far a newer Stage is, and shares it where both are newer: the notice says one of them at a glance, and beside it each
 * has a part of its own.
 *
 * What is open lies over part of the name. The name is a picture, and whoever opened the notice reads the notice: so it
 * may be covered until the pointer leaves, Escape or a press elsewhere. Whatever else is read or pressed stays free.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a ready Stage while a newer Launcher is ready',
  },
  component: HeldLauncher,
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  title: 'Screens/Launcher updates',
});

/**
 * It is downloaded beside the first Stage, whose own screen goes on below.
 */
export const NewerLauncherArriving = meta.story({
  args: {
    screen: 'a download while a newer Launcher arrives',
  },
  name: 'Newer Launcher arriving',
});

NewerLauncherArriving.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerLauncherArriving.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * It opens the next time the Launcher is started, or at once for whoever presses the button.
 */
export const NewerLauncherReady = meta.story({
  args: {
    screen: 'a ready Stage while a newer Launcher is ready',
  },
  name: 'Newer Launcher ready',
  tags: ['picture'],
});

NewerLauncherReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerLauncherReady.test('fits the largest window', LARGEST_WINDOW, fits);

NewerLauncherReady.test('takes one press, and none while the restart is under way', async ({ canvas, userEvent: person }) => {
  const restart = canvas.getByRole('button', {
    name: 'Restart to update',
  });

  await expect(restart).toHaveAttribute('aria-disabled', 'false');
  await person.click(restart);
  await expect(restart).toHaveAttribute('aria-disabled', 'true');
});

/**
 * A Stage that runs closes with the restart, which stands beside the button. A newer Stage arrives meanwhile, and what
 * can be done comes first.
 */
export const BothAtOnce = meta.story({
  args: {
    screen: 'a playing Show while a newer Launcher is ready and a newer Stage arrives',
  },
  name: 'Both at once',
  tags: ['picture'],
});

BothAtOnce.test('fits the smallest window', SMALLEST_WINDOW, fits);

BothAtOnce.test('fits the largest window', LARGEST_WINDOW, fits);

BothAtOnce.test('covers the name alone in the smallest window', SMALLEST_WINDOW, coversNameAlone);

BothAtOnce.test('says that the restart closes the Stage, and how far the newer one is', async ({ canvas }) => {
  await expect(canvas.getByRole('group', DETAILS)).toHaveTextContent('Launcher 10.21.31 is ready. Restarting closes the Stage.Restart to updateStage 10.21.30 is on its way. 47.1 GB of 110.8 GB');
});

/**
 * macOS opened it from a temporary place, where nothing can be replaced. It says so before it downloads anything, with
 * what to do about it by hand, as long as the Launcher does not offer to move itself.
 */
export const LauncherNotReplaceable = meta.story({
  args: {
    screen: 'a ready Stage in a Launcher that cannot be replaced',
  },
  name: 'Launcher not replaceable',
  tags: ['picture'],
});

LauncherNotReplaceable.test('fits the smallest window', SMALLEST_WINDOW, fits);

LauncherNotReplaceable.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The newer one did not work, so the Launcher in use came back. It says so until it is opened again.
 */
export const NewerLauncherSetAside = meta.story({
  args: {
    screen: 'a ready Stage after a newer Launcher was set aside',
  },
  name: 'Newer Launcher set aside',
  tags: ['picture'],
});

NewerLauncherSetAside.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerLauncherSetAside.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * macOS did not let the newer one into the place of the Launcher, which stays as it is. The same one is not tried
 * again.
 */
export const NewerLauncherNotPutInPlace = meta.story({
  args: {
    screen: 'a ready Stage after a newer Launcher could not be put in place',
  },
  name: 'Newer Launcher not put in place',
});

NewerLauncherNotPutInPlace.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerLauncherNotPutInPlace.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The disk has too little room for it. It arrives by itself once there is enough.
 */
export const NewerLauncherWaiting = meta.story({
  args: {
    screen: 'a closed Stage while a newer Launcher waits for room',
  },
  name: 'Newer Launcher waiting for room',
});

NewerLauncherWaiting.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerLauncherWaiting.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The longest words there are, beside the longest that say what the Stage does.
 */
export const BesideTheQuestion = meta.story({
  ...DETAILS_OVER_LEAD,
  args: {
    screen: 'the question while a newer Launcher waits for room',
  },
  name: 'Beside the question',
});

BesideTheQuestion.test('fits the smallest window', SMALLEST_WINDOW, fits);

BesideTheQuestion.test('fits the largest window', LARGEST_WINDOW, fits);
