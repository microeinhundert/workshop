import { Function, Option, Predicate } from 'effect';

import type { SetAsideVersion } from '#src/features/app-update/model/app-start.ts';
import { type ApplicationsPlace, AppUpdateState, type PlaceFault } from '#src/features/app-update/model/app-update-state.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What the update of an app does now.
 */
type AppUpdateStep = Exclude<
  AppUpdateState,
  {
    readonly _tag: 'NotPossible' | 'Off' | 'Ready' | 'SetAside';
  }
>;

/**
 * What an app knows of the update of itself.
 */
export interface AppProgress {
  /**
   * Why the app cannot be replaced where it is, none where it can or was not looked at yet.
   */
  readonly fault: Option.Option<PlaceFault>;
  /**
   * Whether the app moves to another place now.
   */
  readonly isMoving: boolean;
  /**
   * The folder in which the app could be replaced, none where there is no fault, or no folder that would help.
   */
  readonly newPlace: Option.Option<ApplicationsPlace>;
  /**
   * The newer Version that did not work or could not be put in place, where the app found so as it was opened.
   */
  readonly setAside: Option.Option<SetAsideVersion>;
  /**
   * The newer Version that is unpacked beside the app and was checked since the app was opened.
   */
  readonly staged: Option.Option<MacAppVersion>;
  readonly step: AppUpdateStep;
}

/**
 * What an app knows of the update of itself as it is opened.
 */
export const progressFrom = (setAside: AppProgress['setAside']): AppProgress => {
  return {
    fault: Option.none(),
    isMoving: false,
    newPlace: Option.none(),
    setAside,
    staged: Option.none(),
    step: AppUpdateState.cases.Idle.make({}),
  };
};

/**
 * Tells that a newer Version is there.
 */
const readyWith = ({ version }: { readonly version: VersionNumber }): AppUpdateState => {
  return AppUpdateState.cases.Ready.make({
    version,
  });
};

/**
 * Whether nothing newer has come so far that a person is told of it.
 */
const isQuiet = Predicate.or(AppUpdateState.guards.Checking, AppUpdateState.guards.Idle);

/**
 * What is told of an update, the first of these that is so:
 *
 * 1. The app cannot be replaced where it is, also over a Version that is there, which could not take its place.
 * 2. A newer Version is there, for as long as a still newer one is looked for and fetched:
 *    a person can have it at once, and nothing of the rest is theirs to wait for.
 * 3. A newer Version is on its way.
 * 4. The last one was set aside.
 */
export const toldOf = ({ fault, isMoving, newPlace, setAside, staged, step }: AppProgress): AppUpdateState => {
  const notPossible = Option.map(fault, (known): AppUpdateState => {
    return AppUpdateState.cases.NotPossible.make({
      fault: known,
      move: Option.map(newPlace, (to) => {
        return {
          isUnderWay: isMoving,
          to,
        };
      }),
    });
  });

  const arriving = Option.liftPredicate(step, Predicate.not(isQuiet));

  const back = Option.map(setAside, (known): AppUpdateState => {
    return AppUpdateState.cases.SetAside.make(known);
  });

  return Option.getOrElse(Option.firstSomeOf<AppUpdateState>([notPossible, Option.map(staged, readyWith), arriving, back]), Function.constant<AppUpdateState>(step));
};
