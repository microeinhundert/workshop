import { expect } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * What the Launcher says where an installation has failed. Each is a page: what happened, why, and the one thing to do
 * about it. The name is a bare outline, since there is no Stage to light it.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a source out of reach',
  },
  component: HeldLauncher,
  title: 'Screens/Failures',
});

/**
 * What arrived is not what was sent.
 */
export const DamagedDownload = meta.story({
  args: {
    screen: 'a damaged download',
  },
  name: 'Damaged download',
  tags: ['picture'],
});

DamagedDownload.test('fits the smallest window', SMALLEST_WINDOW, fits);

DamagedDownload.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * There is no room for the Stage, with the longest amount there is.
 */
export const FullDisk = meta.story({
  args: {
    screen: 'a full disk',
  },
  name: 'Full disk',
  tags: ['picture'],
});

FullDisk.test('fits the smallest window', SMALLEST_WINDOW, fits);

FullDisk.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Launcher can neither read nor write where it keeps the Stage.
 */
export const UnusableFolder = meta.story({
  args: {
    screen: 'a folder that cannot be used',
  },
  name: 'Unusable folder',
  tags: ['picture'],
});

UnusableFolder.test('fits the smallest window', SMALLEST_WINDOW, fits);

UnusableFolder.test('fits the largest window', LARGEST_WINDOW, fits);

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
 * The list of downloads does not carry the right signature. Its lead is the longest there is.
 */
export const UntrustedDownloads = meta.story({
  args: {
    screen: 'a list of downloads that is not trusted',
  },
  name: 'Untrusted downloads',
  tags: ['picture'],
});

UntrustedDownloads.test('fits the smallest window', SMALLEST_WINDOW, fits);

UntrustedDownloads.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * A build without an address to download from. There is nothing to press, since nothing would help.
 */
export const NoDownloadSource = meta.story({
  args: {
    screen: 'a build without a source',
  },
  name: 'No download source',
  tags: ['picture'],
});

NoDownloadSource.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoDownloadSource.test('fits the largest window', LARGEST_WINDOW, fits);

NoDownloadSource.test('says of itself that it does not update', async ({ canvas, userEvent }) => {
  await userEvent.hover(
    canvas.getByRole('button', {
      name: 'Launcher 10.20.30',
    }),
  );

  const details = await canvas.findByRole('group', {
    name: 'Details',
  });

  await expect(details).toHaveTextContent('This build does not update itself.');
});

/**
 * The download cannot be reached. What has arrived is kept.
 */
export const NoConnection = meta.story({
  args: {
    screen: 'a source out of reach',
  },
  name: 'No connection',
  tags: ['picture'],
});

NoConnection.test('fits the smallest window', SMALLEST_WINDOW, fits);

NoConnection.test('fits the largest window', LARGEST_WINDOW, fits);
