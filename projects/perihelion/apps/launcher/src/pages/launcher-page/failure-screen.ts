import type { AppUpdateState, InstallFailure } from '@microeinhundert/updates';
import { Function, Match } from 'effect';

import { failurePage } from '#src/pages/launcher-page/failure-page.ts';
import { versionMissingPage } from '#src/pages/launcher-page/older-launcher-screen.ts';
import { type PageScreen, roomAmount, type ScreenAction, type StageKey } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * The button that begins a failed installation again, in the words of its screen.
 */
const retryWith = (label: string): readonly ScreenAction[] => {
  return [
    {
      command: 'retry',
      label,
      rank: 'main',
    },
  ];
};

/**
 * The page of a download that is not what was sent.
 */
const ARCHIVE_DAMAGED_PAGE = failurePage({
  actions: retryWith('Download again'),
  help: [['Downloading it again usually helps.']],
  key: 'archive-damaged',
  title: ['The download', 'was damaged'],
  what: 'What arrived isn’t the Stage as it was sent, so none of it was used.',
});

/**
 * The page of a disk without room, which names the room that is missing.
 */
const diskFullPage = (missing: number) => {
  return failurePage({
    actions: retryWith('Try again'),
    help: [['Free up that much, then try again.']],
    key: 'disk-full',
    title: ['There isn’t', 'enough space'],
    what: `The Stage needs ${roomAmount(missing)} more on this disk.`,
  });
};

/**
 * The page of a folder that can be neither read nor written.
 */
const LIBRARY_UNUSABLE_PAGE = failurePage({
  actions: retryWith('Try again'),
  help: [['Restart the computer, then try again.']],
  key: 'library-unusable',
  title: ['The Launcher can’t', 'use its folder'],
  what: 'The Launcher keeps the Stage in its own folder, but couldn’t read or write there.',
});

/**
 * The page of a build that knows no address to download from.
 */
const SOURCE_UNKNOWN_PAGE = failurePage({
  actions: [],
  help: [['Ask whoever gave it to you for one that has it.']],
  key: 'source-unknown',
  title: ['This Launcher has', 'no download source'],
  what: 'It was built without the address the Stage is downloaded from.',
});

/**
 * The page of a download out of reach.
 */
const SOURCE_UNREACHABLE_PAGE = failurePage({
  actions: retryWith('Try again'),
  help: [['Check your internet connection, then try again.'], ['What has arrived so far is kept.']],
  key: 'source-unreachable',
  title: ['The download', 'stopped'],
  what: 'The Launcher couldn’t reach the download.',
});

/**
 * The page of a list that does not carry a signature the Launcher trusts.
 */
const VERSION_LIST_UNTRUSTED_PAGE = failurePage({
  actions: retryWith('Try again'),
  help: [['Try again on another network.']],
  key: 'version-list-untrusted',
  title: ['The download', 'can’t be trusted'],
  what: 'The list of downloads isn’t one that this Launcher trusts, so nothing was downloaded.',
});

/**
 * The page of an installation that failed: what happened in plain words, and what helps. What only a programmer reads
 * of a failure, its cause, stays in the log. Where only a newer Launcher helps, the page says how far that one is.
 */
export const failureScreen = (failure: InstallFailure, launcherUpdate: AppUpdateState): PageScreen<StageKey> => {
  return Match.valueTags(failure, {
    ArchiveDamaged: Function.constant(ARCHIVE_DAMAGED_PAGE),
    DiskFull: ({ missing }) => {
      return diskFullPage(missing);
    },
    LibraryUnusable: Function.constant(LIBRARY_UNUSABLE_PAGE),
    SourceUnknown: Function.constant(SOURCE_UNKNOWN_PAGE),
    SourceUnreachable: Function.constant(SOURCE_UNREACHABLE_PAGE),
    VersionListUntrusted: Function.constant(VERSION_LIST_UNTRUSTED_PAGE),
    VersionMissing: () => {
      return versionMissingPage(launcherUpdate);
    },
  });
};
