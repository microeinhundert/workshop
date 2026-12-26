import { Match } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { amountsUpTo, DARK_SCREEN, type LauncherScreen, type ScreenAction } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * The button that begins a failed installation again, in the words of its screen.
 */
const retryWith = (label: string): readonly ScreenAction[] => {
  return [
    {
      command: 'retry',
      isMain: true,
      label,
    },
  ];
};

/**
 * The screen of a disk without room, which names the room that is missing.
 */
const diskFullScreen = (missing: number): LauncherScreen => {
  const amount = amountsUpTo(missing)(missing);

  return {
    ...DARK_SCREEN,
    actions: retryWith('Try again'),
    key: 'disk-full',
    text: `The Stage needs ${amount} more on this disk. Free that much space, then try again.`,
    title: 'There is not enough space',
  };
};

/**
 * The screen of an installation that failed: what happened in plain words, and what helps. What only a programmer reads
 * of a failure, its cause, stays in the log.
 */
export const failureScreen = Match.typeTags<InstallFailure, LauncherScreen>()({
  ArchiveDamaged: () => {
    return {
      ...DARK_SCREEN,
      actions: retryWith('Download again'),
      key: 'archive-damaged',
      text: 'What arrived is not the Stage as it was sent, so none of it is used. Downloading it again usually helps.',
      title: 'The download arrived damaged',
    };
  },
  DiskFull: ({ missing }) => {
    return diskFullScreen(missing);
  },
  LibraryUnusable: () => {
    return {
      ...DARK_SCREEN,
      actions: retryWith('Try again'),
      key: 'library-unusable',
      text: 'The Launcher keeps the Stage in a folder of its own, and could not read or write there. Restart the computer, then try again.',
      title: 'The Launcher cannot use its folder',
    };
  },
  ReleaseMissing: () => {
    return {
      ...DARK_SCREEN,
      actions: retryWith('Look again'),
      key: 'release-missing',
      text: 'No download fits both this kind of computer and this version of the Launcher. Get the newest Launcher, or look again another day.',
      title: 'There is no Stage for this computer yet',
    };
  },
  ReleasesUntrusted: () => {
    return {
      ...DARK_SCREEN,
      actions: retryWith('Try again'),
      key: 'releases-untrusted',
      text: 'The list of downloads does not carry the signature this Launcher trusts, so nothing was downloaded. Try again on another network.',
      title: 'The download cannot be trusted',
    };
  },
  SourceUnknown: () => {
    return {
      ...DARK_SCREEN,
      key: 'source-unknown',
      text: 'This Launcher was built without the address the Stage is downloaded from. Ask whoever gave it to you for one that has it.',
      title: 'This Launcher has no download source',
    };
  },
  SourceUnreachable: () => {
    return {
      ...DARK_SCREEN,
      actions: retryWith('Try again'),
      key: 'source-unreachable',
      text: 'The Launcher could not reach the download. Check the internet connection, then try again. What has arrived so far is kept.',
      title: 'The download stopped',
    };
  },
});
