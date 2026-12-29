import { Function, Match } from 'effect';

import type { HandOverStage } from '#src/features/app-update/model/hand-over-stage.ts';

/**
 * What an app that starts finds of a change that has begun.
 */
interface FoundHandOver {
  /**
   * Whether the old app lies where it waits meanwhile.
   */
  readonly hasAside: boolean;
  /**
   * Whether an app lies where a person opens it.
   */
  readonly hasPlace: boolean;
  /**
   * Whether the newer app lies where it was fetched to.
   */
  readonly hasStaged: boolean;
  /**
   * Whether the app that runs was opened from the place and another build lies there now: one that was opened before
   * the apps were moved runs on under the path of the other.
   */
  readonly isOther: boolean;
  /**
   * Whether the change is so old that no script can be at work on it.
   */
  readonly isOverdue: boolean;
  /**
   * Whether the app that runs was opened from the place, and not from where the old one waits or from a copy elsewhere.
   */
  readonly runsInPlace: boolean;
  readonly stage: HandOverStage;
}

/**
 * The next step of an app that starts and finds a change that has begun.
 * Each is one that may be interrupted and is found again by the next start:
 *
 * - `drop`: there is nothing left to do, so the record goes.
 * - `finish`: the new app has confirmed. The old one is removed, then the record.
 * - `give-way`: the app in the place is the one to run. This one opens it and quits.
 * - `name-changing`, `name-refused`, `name-trial`: the record goes on to that stage.
 * - `put-back`: the old app is moved from where it waits into the empty place.
 * - `refuse`: the new app did not work, or could not be moved. It is noted, removed, and then the record is.
 * - `take-out`: the new app is moved from the place to where it came from.
 * - `try`: this is the new app, which has yet to confirm.
 */
export type HandOverRepair = 'drop' | 'finish' | 'give-way' | 'name-changing' | 'name-refused' | 'name-trial' | 'put-back' | 'refuse' | 'take-out' | 'try';

/**
 * The next step for a change whose record says that nothing more is moved.
 */
const settledRepair = ({ hasAside, hasPlace, runsInPlace }: FoundHandOver, settle: HandOverRepair): HandOverRepair => {
  if (!hasPlace && hasAside) {
    return 'put-back';
  }

  if (!runsInPlace && hasPlace) {
    return 'give-way';
  }

  return settle;
};

/**
 * The next step for a change that is not over, where the new app is not known to
 * lie in the place. Otherwise it is the one the stage of the change asks for.
 */
const openRepair = ({ hasAside, hasPlace, hasStaged }: FoundHandOver, goOn: HandOverRepair): HandOverRepair => {
  if (!hasAside) {
    return 'drop';
  }

  if (!hasPlace) {
    return 'put-back';
  }

  // The new app is still where it was fetched to, so a person has put an app of their own into the place: it stays.
  if (hasStaged) {
    return 'drop';
  }

  return goOn;
};

/**
 * The next step where the new app lies in the place and the script did not come to watch it, or no longer does.
 */
const unwatchedRepair = ({ runsInPlace }: FoundHandOver): HandOverRepair => {
  if (runsInPlace) {
    return 'name-trial';
  }

  return 'take-out';
};

/**
 * The next step where the new app lies in the place and has yet to confirm.
 */
const trialRepair = ({ isOverdue, runsInPlace }: FoundHandOver): HandOverRepair => {
  if (runsInPlace) {
    return 'try';
  }

  if (isOverdue) {
    return 'name-changing';
  }

  return 'give-way';
};

/**
 * The next step where the new app is on its way out of the place, which it has left where no old one waits any more.
 */
const returningRepair = (found: FoundHandOver): HandOverRepair => {
  if (!found.hasAside) {
    return 'name-refused';
  }

  return openRepair(found, unwatchedRepair(found));
};

/**
 * The next step of an app that starts and finds a change that has begun, by the stage of
 * its record and by which apps are where. It never judges the new app, which only the
 * script does that watches it: a change whose script was ended is taken back, or tried on.
 *
 * `tooling/models/HandOver.tla` checks that these steps, each repeated until
 * there is no record, leave an app in the place whatever interrupts them.
 */
export const nextRepair = (found: FoundHandOver): HandOverRepair => {
  if (found.isOther) {
    return 'give-way';
  }

  return Match.value(found.stage).pipe(
    Match.withReturnType<HandOverRepair>(),
    Match.when('awaited', Function.constant('drop')),
    Match.when('changing', () => {
      return openRepair(found, unwatchedRepair(found));
    }),
    Match.when('confirmed', () => {
      return settledRepair(found, 'finish');
    }),
    Match.whenOr('refused', 'unmoved', () => {
      return settledRepair(found, 'refuse');
    }),
    Match.when('returning', () => {
      return returningRepair(found);
    }),
    Match.when('trial', () => {
      return openRepair(found, trialRepair(found));
    }),
    Match.exhaustive,
  );
};
