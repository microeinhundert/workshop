import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * The page about reports: the question until it is answered, and what holds from then on. It opens over a screen of the
 * Stage, whose light it keeps, and the header says what goes on behind it.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'the question beside a ready Stage',
  },
  component: HeldLauncher,
  title: 'Screens/Reports',
});

/**
 * The question, once the download has begun. It holds nothing up: the header says how far the download is.
 */
export const AskedDuringADownload = meta.story({
  args: {
    screen: 'the question during a download',
  },
  name: 'Asked during a download',
});

AskedDuringADownload.test('fits the smallest window', SMALLEST_WINDOW, fits);

AskedDuringADownload.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The question while the Stage waits. The header offers to start it, so nobody has to answer first.
 */
export const AskedBesideAReadyStage = meta.story({
  args: {
    screen: 'the question beside a ready Stage',
  },
  name: 'Asked beside a ready Stage',
  tags: ['picture'],
});

AskedBesideAReadyStage.test('fits the smallest window', SMALLEST_WINDOW, fits);

AskedBesideAReadyStage.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The question with the longest words in its header.
 */
export const AskedOnceTheStageHasClosed = meta.story({
  args: {
    screen: 'the question once the Stage has closed',
  },
  name: 'Asked once the Stage has closed',
});

AskedOnceTheStageHasClosed.test('fits the smallest window', SMALLEST_WINDOW, fits);

AskedOnceTheStageHasClosed.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The question, opened by the person over the warning, with a way back. It never comes there by itself.
 */
export const AskedOverAWarning = meta.story({
  args: {
    screen: 'the question opened over a warning',
  },
  name: 'Asked over a warning',
  tags: ['picture'],
});

AskedOverAWarning.test('fits the smallest window', SMALLEST_WINDOW, fits);

AskedOverAWarning.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * A yes that could not be written down does not hold: the question stays.
 */
export const UnsavedYes = meta.story({
  args: {
    screen: 'a yes that could not be kept',
  },
  name: 'Unsaved yes',
});

UnsavedYes.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnsavedYes.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * A no holds at once, also where it could not be written down.
 */
export const UnsavedNo = meta.story({
  args: {
    screen: 'a no that could not be kept',
  },
  name: 'Unsaved no',
  tags: ['picture'],
});

UnsavedNo.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnsavedNo.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same over a playing Show.
 */
export const UnsavedNoOverAShow = meta.story({
  args: {
    screen: 'a no over a playing Show that could not be kept',
  },
  name: 'Unsaved no over a Show',
});

UnsavedNoOverAShow.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnsavedNoOverAShow.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same over the warning.
 */
export const UnsavedNoOverAWarning = meta.story({
  args: {
    screen: 'a no over a warning that could not be kept',
  },
  name: 'Unsaved no over a warning',
});

UnsavedNoOverAWarning.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnsavedNoOverAWarning.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * What holds after a yes, opened over a playing Show.
 */
export const On = meta.story({
  args: {
    screen: 'reports that are on',
  },
  tags: ['picture'],
});

On.test('fits the smallest window', SMALLEST_WINDOW, fits);

On.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * What holds after a no, opened over a download.
 */
export const Off = meta.story({
  args: {
    screen: 'reports that are off',
  },
});

Off.test('fits the smallest window', SMALLEST_WINDOW, fits);

Off.test('fits the largest window', LARGEST_WINDOW, fits);
