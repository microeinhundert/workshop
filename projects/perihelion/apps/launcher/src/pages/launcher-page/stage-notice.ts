import { InstallState, type UpdateState } from '@microeinhundert/updates';
import { Match, Option } from 'effect';

import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import type { ScreenFigure } from '#src/pages/launcher-page/screen-figure.ts';
import { arrivedOf } from '#src/pages/launcher-page/screen-parts.ts';
import type { NoticeLight } from '#src/shared/ui/notice.tsx';

/**
 * A number that counts, in the colour of its part.
 */
interface NoticeFigure extends ScreenFigure {
  readonly kind: 'figure';
}

/**
 * A word that stands, and how the light goes through it.
 */
interface NoticeWord {
  readonly kind: 'word';
  readonly light: NoticeLight;
  readonly text: string;
}

/**
 * What the header says of the installed Stage and of a newer one, on every screen.
 */
export interface StageNotice {
  /**
   * What there is to know beside it: which Version it is about, and what follows from that.
   */
  readonly details: readonly [string, string];
  readonly label: string;
  /**
   * What a screen reader is told as it comes, empty where nothing new has happened.
   */
  readonly news: string;
  /**
   * What is said, but for its numbers: the words come anew where it changes.
   */
  readonly phase: 'downloading' | 'installed' | 'ready' | 'unpacking';
  readonly value: NoticeFigure | NoticeWord;
}

/**
 * The notice of the Stage that starts now, while no newer one is known of.
 */
const installedNotice = (version: string, light: NoticeLight, next: string): StageNotice => {
  return {
    details: [`Version ${version} is installed.`, next],
    label: 'Stage',
    news: '',
    phase: 'installed',
    value: {
      kind: 'word',
      light,
      text: version,
    },
  };
};

/**
 * The notice of a newer Stage that is downloaded.
 */
const downloadingNotice = ({ received, size, version }: (typeof UpdateState.cases.Downloading)['Type']): StageNotice => {
  const { amount, part, percent } = arrivedOf(received, size);

  return {
    details: [`Version ${version} is on its way.`, amount],
    label: 'New Stage',
    news: 'A new Stage is on its way.',
    phase: 'downloading',
    value: {
      kind: 'figure',
      part,
      text: percent,
    },
  };
};

/**
 * The notice of a newer Stage that is unpacked.
 */
const unpackingNotice = ({ version }: (typeof UpdateState.cases.Unpacking)['Type']): StageNotice => {
  return {
    details: [`Version ${version} has arrived.`, 'The Launcher is unpacking it.'],
    label: 'New Stage',
    news: '',
    phase: 'unpacking',
    value: {
      kind: 'word',
      light: 'passing',
      text: 'unpacking',
    },
  };
};

/**
 * The notice of a newer Stage that is the next to start.
 */
const readyNotice = ({ version }: (typeof UpdateState.cases.Ready)['Type']): StageNotice => {
  return {
    details: [`Version ${version} is ready.`, 'It opens the next time you start the Stage.'],
    label: 'New Stage',
    news: 'A new Stage is ready.',
    phase: 'ready',
    value: {
      kind: 'word',
      light: 'full',
      text: 'ready',
    },
  };
};

/**
 * What the header says of the installed Stage and of a newer one, none while there is no Stage: a first one has a
 * screen of its own.
 */
export const stageNotice = ({ install, update }: Pick<LauncherSnapshot, 'install' | 'update'>): Option.Option<StageNotice> => {
  return Option.map(Option.liftPredicate(install, InstallState.guards.Installed), ({ version }) => {
    return Match.valueTags(update, {
      Checking: () => {
        return installedNotice(version, 'passing', 'The Launcher is looking for a newer one.');
      },
      Downloading: downloadingNotice,
      Idle: () => {
        return installedNotice(version, 'none', 'A newer one arrives by itself.');
      },
      Off: () => {
        return installedNotice(version, 'none', 'This build of the Launcher does not update it.');
      },
      Ready: readyNotice,
      Unpacking: unpackingNotice,
    });
  });
};
