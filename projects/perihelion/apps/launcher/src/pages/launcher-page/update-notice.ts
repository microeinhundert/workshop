import { LookupTable } from '@microeinhundert/effect-kit';
import { AppUpdateState, type PlaceFault, type UpdateState } from '@microeinhundert/updates';
import { Match, Option, Tuple } from 'effect';

import type { ScreenFigure } from '#src/pages/launcher-page/screen-figure.ts';
import { arrivedOf, roomAmount, type ScreenAction } from '#src/pages/launcher-page/screen-parts.ts';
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
 * What there is to know beside the notice of one thing: which one it is about and what follows from that, and the
 * button that takes the next step, none where nothing is to be done.
 */
export interface NoticePart {
  readonly action: Option.Option<ScreenAction>;
  readonly details: readonly string[];
  /**
   * What is said, but for its numbers: the words come anew where it changes.
   */
  readonly key: string;
}

/**
 * How far something newer is, in the order in which it is said at a glance where two things are newer at once: what
 * waits for the person, what the person can do, what goes on, and what only is so.
 */
const STEPS = Tuple.make('waiting', 'restartable', 'downloading', 'unpacking', 'set-aside', 'ready', 'not-possible');

/**
 * How far something newer is.
 */
type NoticeStep = (typeof STEPS)[number];

/**
 * What is newer: the Launcher itself, or the Stage.
 */
type NoticeSubject = 'Launcher' | 'Stage';

/**
 * What the header says of something newer.
 */
export interface UpdateNotice extends Omit<NoticePart, 'key'> {
  readonly label: string;
  /**
   * What a screen reader is told as it comes, empty where nothing new has happened.
   */
  readonly news: string;
  readonly step: NoticeStep;
  readonly subject: NoticeSubject;
  readonly value: NoticeFigure | NoticeWord;
}

/**
 * Something newer that is downloaded.
 */
type Downloading = (typeof UpdateState.cases.Downloading)['Type'];

/**
 * Something newer that did not work, and what is in use instead.
 */
type SetAside = (typeof UpdateState.cases.SetAside)['Type'];

/**
 * Something newer that is unpacked.
 */
type Unpacking = (typeof UpdateState.cases.Unpacking)['Type'];

/**
 * Something newer that the disk has no room for.
 */
type WaitingForRoom = (typeof UpdateState.cases.WaitingForRoom)['Type'];

/**
 * How early the notice is said at a glance, the lowest number first.
 */
export const turnOf = ({ step }: UpdateNotice): number => {
  return STEPS.indexOf(step);
};

/**
 * The notice of something newer that is downloaded.
 */
const downloadingNotice = (subject: NoticeSubject, { received, size, version }: Downloading): UpdateNotice => {
  const { amount, part, percent } = arrivedOf(received, size);

  return {
    action: Option.none(),
    details: [`${subject} ${version} is on its way.`, amount],
    label: `New ${subject}`,
    news: `A new ${subject} is on its way.`,
    step: 'downloading',
    subject,
    value: {
      kind: 'figure',
      part,
      text: percent,
    },
  };
};

/**
 * The notice of something newer that is unpacked.
 */
const unpackingNotice = (subject: NoticeSubject, { version }: Unpacking): UpdateNotice => {
  return {
    action: Option.none(),
    details: [`${subject} ${version} has arrived.`, 'The Launcher is unpacking it.'],
    label: `New ${subject}`,
    news: '',
    step: 'unpacking',
    subject,
    value: {
      kind: 'word',
      light: 'passing',
      text: 'unpacking',
    },
  };
};

/**
 * The notice of something newer that the disk has no room for yet. The amount follows the disk, so a screen reader is
 * told once that there is too little and not each time it changes.
 */
const waitingNotice = (subject: NoticeSubject, { missing, version }: WaitingForRoom): UpdateNotice => {
  const amount = roomAmount(missing);

  return {
    action: Option.none(),
    details: [`${subject} ${version} is waiting for room on this disk.`, `Free ${amount} more, and it arrives by itself.`],
    label: `New ${subject} needs`,
    news: `A new ${subject} is waiting for room on this disk.`,
    step: 'waiting',
    subject,
    value: {
      kind: 'word',
      light: 'none',
      text: `${amount} more`,
    },
  };
};

/**
 * What the header says of either until it is there, by how far it is: nothing while nothing newer is known of.
 */
const arrivalNotices = (subject: NoticeSubject) => {
  return {
    Checking: Option.none<UpdateNotice>,
    Downloading: (state: Downloading) => {
      return Option.some(downloadingNotice(subject, state));
    },
    Idle: Option.none<UpdateNotice>,
    Off: Option.none<UpdateNotice>,
    Unpacking: (state: Unpacking) => {
      return Option.some(unpackingNotice(subject, state));
    },
    WaitingForRoom: (state: WaitingForRoom) => {
      return Option.some(waitingNotice(subject, state));
    },
  };
};

/**
 * The notice of something newer that is there, but for what is to be done with it.
 */
const readyNotice = (subject: NoticeSubject): Pick<UpdateNotice, 'label' | 'news' | 'subject' | 'value'> => {
  return {
    label: `New ${subject}`,
    news: `A new ${subject} is ready.`,
    subject,
    value: {
      kind: 'word',
      light: 'full',
      text: 'ready',
    },
  };
};

/**
 * What was wrong with something newer that was set aside: a Stage never came up, while a Launcher may have opened and
 * still not have worked.
 */
const FAULT_WORDS = LookupTable.make<NoticeSubject, string>({
  Launcher: 'didn’t work',
  Stage: 'didn’t start',
});

/**
 * The notice of something newer that did not work, and of the one that is in use instead.
 */
const setAsideNotice = (subject: NoticeSubject, { inUse, version }: SetAside): UpdateNotice => {
  const fault = FAULT_WORDS.get(subject);

  return {
    action: Option.none(),
    details: [`${subject} ${version} ${fault}, so it was set aside.`, `${subject} ${inUse} is in use until a newer one arrives.`],
    label: `New ${subject}`,
    news: `The new ${subject} ${fault} and was set aside. ${subject} ${inUse} is in use.`,
    step: 'set-aside',
    subject,
    value: {
      kind: 'word',
      light: 'none',
      text: 'set aside',
    },
  };
};

/**
 * What the header says of a newer Stage, none where there is none that is known of.
 */
export const stageUpdateNotice = (update: UpdateState): Option.Option<UpdateNotice> => {
  return Match.valueTags(update, {
    ...arrivalNotices('Stage'),
    Ready: ({ version }) => {
      return Option.some<UpdateNotice>({
        ...readyNotice('Stage'),
        action: Option.none(),
        details: [`Stage ${version} is ready.`, 'It opens the next time you start the Stage.'],
        step: 'ready',
      });
    },
    SetAside: (state) => {
      return Option.some(setAsideNotice('Stage', state));
    },
  });
};

/**
 * Why the Launcher cannot be replaced where it is, and what a person can do about it.
 */
const FAULT_DETAILS = LookupTable.make<PlaceFault, readonly string[]>({
  'other-volume': ['Perihelion is on another disk than your home folder.', 'Move it to the disk of your home folder, and open it there.'],
  'read-only': ['Perihelion is on a disk that can’t be written to.', 'Move it to the Applications folder, and open it there.'],
  translocated: ['macOS runs Perihelion from a temporary place.', 'Move it to the Applications folder, and open it there.'],
  unwritable: ['This account may not change Perihelion.', 'Open it once from the account that put it there.'],
});

/**
 * The notice of a Launcher that cannot be replaced where it is.
 */
const notPossibleNotice = (fault: PlaceFault): UpdateNotice => {
  return {
    action: Option.none(),
    details: FAULT_DETAILS.get(fault),
    label: 'Launcher',
    news: 'The Launcher can’t update itself where it is.',
    step: 'not-possible',
    subject: 'Launcher',
    value: {
      kind: 'word',
      light: 'none',
      text: 'can’t update',
    },
  };
};

/**
 * The notice of a newer Launcher that is ready, with the button that restarts for it.
 */
const restartNotice = (version: string, isStageOpen: boolean): UpdateNotice => {
  return {
    ...readyNotice('Launcher'),
    action: Option.some({
      command: 'restart',
      label: 'Restart to update',
      rank: 'main',
    }),
    details: [`Launcher ${version} is ready.`, isStageOpen ? 'Restarting closes the Stage.' : 'It opens the next time you start the Launcher.'],
    step: 'restartable',
  };
};

/**
 * What the header says of a newer Launcher, none where there is none that is known of. A Stage that is open closes as
 * the Launcher restarts, and the notice says so.
 */
export const launcherUpdateNotice = (update: AppUpdateState, isStageOpen: boolean): Option.Option<UpdateNotice> => {
  return Match.valueTags(update, {
    ...arrivalNotices('Launcher'),
    NotPossible: ({ fault }) => {
      return Option.some(notPossibleNotice(fault));
    },
    Ready: ({ version }) => {
      return Option.some(restartNotice(version, isStageOpen));
    },
    SetAside: (state) => {
      return Option.some(setAsideNotice('Launcher', state));
    },
  });
};

/**
 * How a newer Launcher arrives, while none is known of.
 */
export const nextLauncherOf = (update: AppUpdateState): string => {
  if (AppUpdateState.guards.Off(update)) {
    return 'This build does not update itself.';
  }

  if (AppUpdateState.guards.Checking(update)) {
    return 'The Launcher is looking for a newer one.';
  }

  return 'A newer Launcher arrives by itself.';
};
