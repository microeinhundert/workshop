import { InstallState, type UpdateState } from '@microeinhundert/updates';
import { Match, Option, Struct } from 'effect';

import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import type { ScreenFigure } from '#src/pages/launcher-page/screen-figure.ts';
import { arrivedOf, roomAmount } from '#src/pages/launcher-page/screen-parts.ts';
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
 * What the header says at a glance, and what there is to know beside it.
 */
interface NoticeWords {
  /**
   * What there is to know beside it: which Version it is about, and what follows from that. None where nothing does.
   */
  readonly details: readonly string[];
  readonly label: string;
  /**
   * What a screen reader is told as it comes, empty where nothing new has happened.
   */
  readonly news: string;
  /**
   * What is said, but for its numbers: the words come anew where it changes.
   */
  readonly phase: 'downloading' | 'installed' | 'launcher' | 'ready' | 'set-aside' | 'unpacking' | 'waiting';
  readonly value: NoticeFigure | NoticeWord;
}

/**
 * What the header says on every screen: the installed Stage and how far a newer one is, or the Launcher while there is
 * no Stage.
 */
export interface LauncherNotice extends NoticeWords {
  /**
   * What is in use, each with its version, for a person who is asked which one they have.
   */
  readonly versions: readonly string[];
}

/**
 * The notice of the Stage that starts now, while no newer one is known of.
 */
const installedNotice = (version: string, light: NoticeLight, next: string): NoticeWords => {
  return {
    details: [next],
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
const downloadingNotice = ({ received, size, version }: (typeof UpdateState.cases.Downloading)['Type']): NoticeWords => {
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
const unpackingNotice = ({ version }: (typeof UpdateState.cases.Unpacking)['Type']): NoticeWords => {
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
const readyNotice = ({ version }: (typeof UpdateState.cases.Ready)['Type']): NoticeWords => {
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
 * The notice of a newer Stage that did not start, and of the one that is in use instead.
 */
const setAsideNotice = ({ inUse, version }: (typeof UpdateState.cases.SetAside)['Type']): NoticeWords => {
  return {
    details: [`Version ${version} didn’t start, so it was set aside.`, `Version ${inUse} is in use until a newer one arrives.`],
    label: 'New Stage',
    news: `The new Stage didn’t start and was set aside. Version ${inUse} is in use.`,
    phase: 'set-aside',
    value: {
      kind: 'word',
      light: 'none',
      text: 'set aside',
    },
  };
};

/**
 * The notice of a newer Stage that the disk has no room for yet. The amount follows the disk, so a screen reader is
 * told once that there is too little and not each time it changes.
 */
const waitingNotice = ({ missing, version }: (typeof UpdateState.cases.WaitingForRoom)['Type']): NoticeWords => {
  const amount = roomAmount(missing);

  return {
    details: [`Version ${version} is waiting for room on this disk.`, `Free ${amount} more, and it arrives by itself.`],
    label: 'New Stage needs',
    news: 'A new Stage is waiting for room on this disk.',
    phase: 'waiting',
    value: {
      kind: 'word',
      light: 'none',
      text: `${amount} more`,
    },
  };
};

/**
 * The notice of an installed Stage and of a newer one.
 */
const stageNotice = (version: string, update: UpdateState): NoticeWords => {
  return Match.valueTags(update, {
    Checking: () => {
      return installedNotice(version, 'passing', 'The Launcher is looking for a newer Stage.');
    },
    Downloading: downloadingNotice,
    Idle: () => {
      return installedNotice(version, 'none', 'A newer Stage arrives by itself.');
    },
    Off: () => {
      return installedNotice(version, 'none', 'This build updates neither the Stage nor itself.');
    },
    Ready: readyNotice,
    SetAside: setAsideNotice,
    Unpacking: unpackingNotice,
    WaitingForRoom: waitingNotice,
  });
};

/**
 * The notice while there is no Stage: a first one has a screen of its own, so what is said is which Launcher it is.
 */
const alone = ({ hasSource, version }: LauncherSnapshot['launcher']): NoticeWords => {
  return {
    details: hasSource ? [] : ['This build does not update itself.'],
    label: 'Launcher',
    news: '',
    phase: 'launcher',
    value: {
      kind: 'word',
      light: 'none',
      text: version,
    },
  };
};

/**
 * What the header says on every screen, with the versions of the Launcher and of the installed Stage.
 */
export const launcherNotice = ({ install, launcher, update }: Pick<LauncherSnapshot, 'install' | 'launcher' | 'update'>): LauncherNotice => {
  const running = `Launcher ${launcher.version}`;

  return Option.match(Option.liftPredicate(install, InstallState.guards.Installed), {
    onNone: () => {
      return Struct.assign(alone(launcher), {
        versions: [running],
      });
    },
    onSome: ({ version }) => {
      return Struct.assign(stageNotice(version, update), {
        versions: [running, `Stage ${version}`],
      });
    },
  });
};
