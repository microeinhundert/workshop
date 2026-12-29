import { AppUpdateState, InstallState, UpdateState } from '@microeinhundert/updates';
import { Array, Function, Option, Order, pipe, Predicate, String, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { launcherUpdateNotice, MOVED_NOTICE, nextLauncherOf } from '#src/pages/launcher-page/launcher-update-notice.ts';
import { type NoticePart, stageUpdateNotice, turnOf, type UpdateNotice } from '#src/pages/launcher-page/update-notice.ts';

/**
 * What the header says at a glance, and what there is to know beside it.
 */
interface NoticeWords extends Pick<UpdateNotice, 'label' | 'value'> {
  readonly parts: readonly [NoticePart, ...NoticePart[]];
  /**
   * What is said, but for its numbers: the words come anew where it changes.
   */
  readonly phase: string;
}

/**
 * What the header says on every screen: how far something newer is, and what is installed while nothing is.
 */
export interface LauncherNotice extends NoticeWords {
  /**
   * What a screen reader is told as it comes, first of the Launcher
   * and then of the Stage, empty where nothing new has happened to it.
   */
  readonly news: readonly [string, string];
  /**
   * What is in use, each with its version, for a person who is asked which one they have.
   */
  readonly versions: readonly string[];
}

/**
 * What of the snapshot the notice is about.
 */
type NoticeState = Pick<LauncherSnapshot, 'hasMoved' | 'install' | 'launcher' | 'launcherUpdate' | 'run' | 'update'>;

/**
 * What the notice says first where two things are newer.
 */
const byTurn = Order.mapInput(Order.Number, turnOf);

/**
 * Whether a Stage is open, or about to be.
 */
const isStageOpen = Predicate.or(StageRun.guards.Running, StageRun.guards.Starting);

/**
 * The version of the installed Stage, none while there is none.
 */
const stageVersionOf = ({ install }: Pick<NoticeState, 'install'>) => {
  return Option.map(Option.liftPredicate(install, InstallState.guards.Installed), Struct.get('version'));
};

/**
 * How newer versions arrive while there is none, in a Launcher that has an installed Stage.
 */
const nextOf = ({ launcherUpdate, update }: NoticeState): string => {
  if (UpdateState.guards.Off(update)) {
    return 'This build updates neither the Stage nor itself.';
  }

  if (UpdateState.guards.Checking(update) || AppUpdateState.guards.Checking(launcherUpdate)) {
    return 'The Launcher is looking for newer versions.';
  }

  if (AppUpdateState.guards.Off(launcherUpdate)) {
    return 'A newer Stage arrives by itself.';
  }

  return 'Newer versions arrive by themselves.';
};

/**
 * What the notice says at rest: what is installed, whether something newer is looked for, and how that arrives.
 */
interface Resting extends Pick<NoticeWords, 'label' | 'phase'> {
  readonly isLooking: boolean;
  readonly next: string;
  readonly version: string;
}

/**
 * The notice at rest: what is installed, and the light passes through its version while something newer is looked for.
 */
const restingWords = ({ isLooking, label, next, phase, version }: Resting): NoticeWords => {
  return {
    label,
    parts: [
      {
        action: Option.none(),
        details: [next],
        key: phase,
      },
    ],
    phase,
    value: {
      kind: 'word',
      light: isLooking ? 'passing' : 'none',
      text: version,
    },
  };
};

/**
 * What the notice says while nothing newer is known of. A first Stage has a
 * screen of its own, so until it is there the notice says which Launcher it is.
 */
const atRest = (state: NoticeState): NoticeWords => {
  const { launcher, launcherUpdate, update } = state;
  const isLauncherLooked = AppUpdateState.guards.Checking(launcherUpdate);

  return Option.match(stageVersionOf(state), {
    onNone: () => {
      return restingWords({
        isLooking: isLauncherLooked,
        label: 'Launcher',
        next: nextLauncherOf(launcherUpdate),
        phase: 'launcher',
        version: launcher.version,
      });
    },
    onSome: (version) => {
      return restingWords({
        isLooking: isLauncherLooked || UpdateState.guards.Checking(update),
        label: 'Stage',
        next: nextOf(state),
        phase: 'installed',
        version,
      });
    },
  });
};

/**
 * What is said of something newer, but for its numbers.
 */
const keyOf = ({ step, subject }: Pick<UpdateNotice, 'step' | 'subject'>) => {
  return `${String.toLowerCase(subject)}-${step}`;
};

/**
 * What the part of the notice says, but for its numbers. The words over the button stay while the Launcher moves, and
 * the button with them, which has the focus of whoever pressed it.
 */
const partKeyOf = (update: UpdateNotice) => {
  if (update.step !== 'moving') {
    return keyOf(update);
  }

  return keyOf({
    step: 'movable',
    subject: update.subject,
  });
};

/**
 * What the notice says of what is newer, the Launcher before the Stage: each in a part of its own, and at a glance the
 * one whose turn is first. That is the Stage where both are as far, since it is what a person came for.
 */
const ofUpdates = (updates: readonly [UpdateNotice, ...UpdateNotice[]]): NoticeWords => {
  // Sorting leaves what is equal in its order.
  const first = pipe(updates, Array.reverse, Array.sort(byTurn), Array.headNonEmpty);

  return {
    label: first.label,
    parts: Array.map(updates, (update) => {
      return {
        action: update.action,
        details: update.details,
        key: partKeyOf(update),
      };
    }),
    phase: keyOf(first),
    value: first.value,
  };
};

/**
 * What a screen reader is told of something newer.
 */
const newsOf = Option.match<string, UpdateNotice>({
  onNone: Function.constant(''),
  onSome: ({ news }) => {
    return news;
  },
});

/**
 * What the header says on every screen, with the versions of the Launcher and of the installed Stage. How far a newer
 * Stage is counts only beside an installed one: the first has a screen of its own.
 */
export const launcherNotice = (state: NoticeState): LauncherNotice => {
  const { hasMoved, launcher, launcherUpdate, run, update } = state;
  const stageVersion = stageVersionOf(state);
  const ofLauncher = launcherUpdateNotice(launcherUpdate, isStageOpen(run));

  const ofStage = Option.flatMap(stageVersion, () => {
    return stageUpdateNotice(update);
  });

  // The button of a newer Launcher and a newer Stage leave the move no room: what is open covers no more than the name.
  const isFull = AppUpdateState.guards.Ready(launcherUpdate) && Option.isSome(ofStage);
  const ofMove = Option.liftPredicate(MOVED_NOTICE, Function.constant(hasMoved && !isFull));

  const words = Array.match(Array.getSomes([ofMove, ofLauncher, ofStage]), {
    onEmpty: () => {
      return atRest(state);
    },
    onNonEmpty: ofUpdates,
  });

  return {
    ...words,
    news: [newsOf(Option.orElse(ofLauncher, Function.constant(ofMove))), newsOf(ofStage)],
    versions: [
      `Launcher ${launcher.version}`,
      ...Option.toArray(
        Option.map(stageVersion, (version) => {
          return `Stage ${version}`;
        }),
      ),
    ],
  };
};
