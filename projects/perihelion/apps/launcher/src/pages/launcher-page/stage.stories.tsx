import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import preview from '#.storybook/preview.ts';
import { fits, pressing, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * Every screen about the Stage, from its first download to its end. Each stands
 * in the list that the test of the layout measures too, so a new screen goes there first.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a ready Stage',
  },
  component: HeldLauncher,
  title: 'Screens/Stage',
});

/**
 * The Launcher looks whether the Stage is on this computer. The name is unlit: nobody knows yet.
 */
export const LookingForTheStage = meta.story({
  args: {
    screen: 'a Stage that is looked for',
  },
  name: 'Looking for the Stage',
  tags: ['picture'],
});

LookingForTheStage.test('fits the smallest window', SMALLEST_WINDOW, fits);

LookingForTheStage.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage is downloaded. The name fills with light as it arrives.
 */
export const Downloading = meta.story({
  args: {
    screen: 'a download',
  },
  tags: ['picture'],
});

Downloading.test('fits the smallest window', SMALLEST_WINDOW, fits);

Downloading.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same shortly before its end, with the longest amounts there are.
 */
export const NearlyDownloaded = meta.story({
  args: {
    screen: 'a download that is nearly there',
  },
  name: 'Nearly downloaded',
});

NearlyDownloaded.test('fits the smallest window', SMALLEST_WINDOW, fits);

NearlyDownloaded.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * All of it has arrived, but cannot be used yet, so its picture has no colours.
 */
export const Unpacking = meta.story({
  args: {
    screen: 'a Stage that is unpacked',
  },
  tags: ['picture'],
});

Unpacking.test('fits the smallest window', SMALLEST_WINDOW, fits);

Unpacking.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage waits to be started: the name is in full light, and there is one thing to do.
 */
export const Ready = meta.story({
  args: {
    screen: 'a ready Stage',
  },
  tags: ['picture'],
});

Ready.test('fits the smallest window', SMALLEST_WINDOW, fits);

Ready.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage starts. Its light comes up as slowly as a start may take.
 */
export const Starting = meta.story({
  args: {
    screen: 'a Stage that starts',
  },
  tags: ['picture'],
});

Starting.test('fits the smallest window', SMALLEST_WINDOW, fits);

Starting.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage waits for an answer. This is a page, since the person has to read before they press, and the only title
 * in yellow.
 */
export const FlashWarning = meta.story({
  args: {
    screen: 'the warning of flashing light',
  },
  name: 'Flash warning',
  tags: ['picture'],
});

FlashWarning.test('fits the smallest window', SMALLEST_WINDOW, fits);

FlashWarning.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Show plays. The name is lit up to its moment, and the line over it can be moved.
 */
export const Playing = meta.story({
  args: {
    screen: 'a playing Show',
  },
  tags: ['picture'],
});

Playing.test('fits the smallest window', SMALLEST_WINDOW, fits);

Playing.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Show rests, and its light is turned down.
 */
export const Paused = meta.story({
  args: {
    screen: 'a paused Show',
  },
  tags: ['picture'],
});

Paused.test('fits the smallest window', SMALLEST_WINDOW, fits);

Paused.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The person has closed the Stage, whose light goes down before it is gone. The Launcher is held on a playing Show, so
 * the story asks it to close.
 */
export const Closing = meta.story({
  args: {
    screen: 'a playing Show',
  },
  play: pressing({
    button: 'Close the Stage',
    shown: 'Its window closes too.',
  }),
  tags: ['picture'],
});

Closing.test('fits the smallest window', SMALLEST_WINDOW, fits);

Closing.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage was closed without the Launcher, and can be started again.
 */
export const Closed = meta.story({
  args: {
    screen: 'a Stage that has closed',
  },
  tags: ['picture'],
});

Closed.test('fits the smallest window', SMALLEST_WINDOW, fits);

Closed.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * Something else answers in the place of the Stage.
 */
export const AnotherStageOpen = meta.story({
  args: {
    screen: 'another Stage in its place',
  },
  name: 'Another Stage open',
  tags: ['picture'],
});

AnotherStageOpen.test('fits the smallest window', SMALLEST_WINDOW, fits);

AnotherStageOpen.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Stage and the Launcher do not speak the same language, so the Launcher closed it.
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
