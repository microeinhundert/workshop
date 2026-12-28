import { Array, Match, Option } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { amountsUpTo, type PageScreen, type ScreenAction, type StageKey } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * What differs from one failure to the next.
 */
interface FailureWords<Key extends StageKey> extends Pick<PageScreen<Key>, 'actions' | 'key' | 'title'> {
  /**
   * What the person can do, over the button that does it, and beside it what they need not worry about, a sentence
   * each.
   */
  readonly help: readonly string[];
  /**
   * What happened, in one sentence.
   */
  readonly what: string;
}

/**
 * The page of something that failed: what happened, what helps, and below it the one step on from there. The light is
 * out.
 */
export const failurePage = <const Key extends StageKey>({ actions, help, key, title, what }: FailureWords<Key>): PageScreen<Key> => {
  return {
    actions,
    caption: Option.none(),
    facts: Array.map(help, Array.of),
    key,
    kind: 'page',
    lead: [what],
    light: {
      kind: 'outline',
    },
    note: Option.none(),
    question: Option.none(),
    title,
    tone: 'plain',
  };
};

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
 * The page of a disk without room, which names the room that is missing.
 */
const diskFullPage = (missing: number) => {
  const amount = amountsUpTo(missing)(missing);

  return failurePage({
    actions: retryWith('Try again'),
    help: ['Free up that much, then try again.'],
    key: 'disk-full',
    title: ['There isn’t', 'enough space'],
    what: `The Stage needs ${amount} more on this disk.`,
  });
};

/**
 * The page of an installation that failed: what happened in plain words, and what helps. What only a programmer reads
 * of a failure, its cause, stays in the log.
 */
export const failureScreen = Match.typeTags<InstallFailure, PageScreen<StageKey>>()({
  ArchiveDamaged: () => {
    return failurePage({
      actions: retryWith('Download again'),
      help: ['Downloading it again usually helps.'],
      key: 'archive-damaged',
      title: ['The download', 'was damaged'],
      what: 'What arrived isn’t the Stage as it was sent, so none of it was used.',
    });
  },
  DiskFull: ({ missing }) => {
    return diskFullPage(missing);
  },
  LibraryUnusable: () => {
    return failurePage({
      actions: retryWith('Try again'),
      help: ['Restart the computer, then try again.'],
      key: 'library-unusable',
      title: ['The Launcher can’t', 'use its folder'],
      what: 'The Launcher keeps the Stage in its own folder, but couldn’t read or write there.',
    });
  },
  ReleaseMissing: () => {
    return failurePage({
      actions: retryWith('Look again'),
      help: ['Get the newest Launcher, or look again another day.'],
      key: 'release-missing',
      title: ['No Stage for', 'this computer yet'],
      what: 'No download fits both this kind of computer and this version of the Launcher.',
    });
  },
  ReleasesUntrusted: () => {
    return failurePage({
      actions: retryWith('Try again'),
      help: ['Try again on another network.'],
      key: 'releases-untrusted',
      title: ['The download', 'can’t be trusted'],
      what: 'The list of downloads doesn’t carry the signature this Launcher trusts, so nothing was downloaded.',
    });
  },
  SourceUnknown: () => {
    return failurePage({
      actions: [],
      help: ['Ask whoever gave it to you for one that has it.'],
      key: 'source-unknown',
      title: ['This Launcher has', 'no download source'],
      what: 'It was built without the address the Stage is downloaded from.',
    });
  },
  SourceUnreachable: () => {
    return failurePage({
      actions: retryWith('Try again'),
      help: ['Check your internet connection, then try again.', 'What has arrived so far is kept.'],
      key: 'source-unreachable',
      title: ['The download', 'stopped'],
      what: 'The Launcher couldn’t reach the download.',
    });
  },
});
