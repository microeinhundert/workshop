import { LookupTable } from '@microeinhundert/effect-kit';
import { type ApplicationsPlace, AppUpdateState, type PlaceFault, type SetAsideReason } from '@microeinhundert/updates';
import { Match, Option, Struct } from 'effect';

import { arrivalNotices, readyNotice, setAsideNotice, type UpdateNotice } from '#src/pages/launcher-page/update-notice.ts';

/**
 * A place the Launcher can move to, and whether it does.
 */
type AppMove = Option.Option.Value<(typeof AppUpdateState.cases.NotPossible)['Type']['move']>;

/**
 * Why the Launcher cannot be replaced where it is, and what a person can do about it by hand.
 */
interface FaultWords {
  readonly byHand: string;
  readonly reason: string;
}

/**
 * Why the Launcher cannot be replaced where it is, and what a person can do about it by hand.
 */
const FAULT_WORDS = LookupTable.make<PlaceFault, FaultWords>({
  'other-volume': {
    byHand: 'Move it to the disk of your home folder, and open it there.',
    reason: 'Perihelion is on another disk than your home folder.',
  },
  'read-only': {
    byHand: 'Move it to the Applications folder, and open it there.',
    reason: 'Perihelion is on a disk that can’t be written to.',
  },
  translocated: {
    byHand: 'Move it to the Applications folder, and open it there.',
    reason: 'macOS runs Perihelion from a temporary place.',
  },
  unwritable: {
    byHand: 'Open it once from the account that put it there.',
    reason: 'This account may not change Perihelion.',
  },
});

/**
 * What a move changes, by the folder it leads to. It speaks of a copy, since the Launcher that runs stays where it is.
 */
const MOVE_WORDS = LookupTable.make<ApplicationsPlace, string>({
  home: 'A copy in your own Applications folder can update itself.',
  shared: 'A copy in the Applications folder can update itself.',
});

/**
 * The notice of a Launcher that cannot be replaced where it is, for a person who has to help it by hand.
 */
const stuckNotice = (fault: PlaceFault): UpdateNotice => {
  const { byHand, reason } = FAULT_WORDS.get(fault);

  return {
    action: Option.none(),
    details: [reason, byHand],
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
 * What the notice says at a glance and to a screen reader while the Launcher moves. The Launcher quits once it has.
 */
const MOVING_WORDS: Pick<UpdateNotice, 'news' | 'step' | 'value'> = {
  news: 'The Launcher is moving to Applications. It opens again by itself.',
  step: 'moving',
  value: {
    kind: 'word',
    light: 'passing',
    text: 'moving',
  },
};

/**
 * The notice of a Launcher that cannot be replaced where it is and can move to where it can, with the button that does.
 */
const movableNotice = (fault: PlaceFault, { isUnderWay, to }: AppMove, isStageOpen: boolean): UpdateNotice => {
  const { reason } = FAULT_WORDS.get(fault);

  const movable: UpdateNotice = {
    ...stuckNotice(fault),
    action: Option.some({
      command: 'move',
      label: 'Move to Applications',
      rank: 'main',
    }),
    details: [reason, MOVE_WORDS.get(to), ...(isStageOpen ? ['Moving closes the Stage.'] : [])],
    news: 'The Launcher can’t update itself where it is, but it can move.',
    step: 'movable',
  };

  if (!isUnderWay) {
    return movable;
  }

  return Struct.assign(movable, MOVING_WORDS);
};

/**
 * Whether the Launcher moves to another folder, and quits once it has: nothing else can be begun until then.
 */
export const isLauncherMoving = (update: AppUpdateState): update is typeof AppUpdateState.cases.NotPossible.Type => {
  return AppUpdateState.guards.NotPossible(update) && Option.exists(update.move, Struct.get('isUnderWay'));
};

/**
 * The key of the place the button of the notice stands in: the same for as long as
 * it offers the same, on every screen, and another for the next newer Launcher.
 */
export const noticePlaceOf = (update: AppUpdateState): string => {
  if (AppUpdateState.guards.Ready(update)) {
    return `notice-${update._tag}-${update.version}`;
  }

  return `notice-${update._tag}`;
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
 * The notice of a Launcher that has moved to where it lies. It cannot
 * delete the one it was opened from, so it says that a person can.
 */
export const MOVED_NOTICE: UpdateNotice = {
  action: Option.none(),
  details: ['Perihelion is in Applications now.', 'You can delete the one you opened before.'],
  label: 'Launcher',
  news: 'The Launcher has moved to Applications.',
  step: 'moved',
  subject: 'Launcher',
  value: {
    kind: 'word',
    light: 'full',
    text: 'moved',
  },
};

/**
 * What was wrong with a newer Launcher that was set aside. One that `failed` may have opened, and still did not work.
 */
const SET_ASIDE_WORDS = LookupTable.make<SetAsideReason, string>({
  failed: 'didn’t work',
  unmoved: 'couldn’t be put in place',
});

/**
 * What the header says of a newer Launcher, none where there is none that is known of. A
 * Stage that is open closes as the Launcher restarts or moves, and the notice says so.
 */
export const launcherUpdateNotice = (update: AppUpdateState, isStageOpen: boolean): Option.Option<UpdateNotice> => {
  return Match.valueTags(update, {
    ...arrivalNotices('Launcher'),
    NotPossible: ({ fault, move }) => {
      return Option.some(
        Option.match(move, {
          onNone: () => {
            return stuckNotice(fault);
          },
          onSome: (offered) => {
            return movableNotice(fault, offered, isStageOpen);
          },
        }),
      );
    },
    Ready: ({ version }) => {
      return Option.some(restartNotice(version, isStageOpen));
    },
    SetAside: (state) => {
      return Option.some(setAsideNotice('Launcher', state, SET_ASIDE_WORDS.get(state.reason)));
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
