import { Function, Option } from 'effect';

import { AppUpdateState, type PlaceFault } from '#src/features/app-update/model/app-update-state.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What the update of an app does now.
 */
type AppUpdateStep = Exclude<
  AppUpdateState,
  {
    readonly _tag: 'NotPossible' | 'Off' | 'Ready';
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
   * The newer Version that is unpacked beside the app and was checked since the app was opened.
   */
  readonly staged: Option.Option<Pick<Version, 'version'>>;
  readonly step: AppUpdateStep;
}

/**
 * What an app knows of the update of itself as it is opened.
 */
export const NO_PROGRESS: AppProgress = {
  fault: Option.none(),
  staged: Option.none(),
  step: AppUpdateState.cases.Idle.make({}),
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
 * What is told of an update. That the app cannot be replaced comes first, also over a Version that is there, which
 * could not take its place. One that is there is told of for as long as a still newer one is looked for and fetched: a
 * person can have it at once, and nothing of the rest is theirs to wait for.
 */
export const toldOf = ({ fault, staged, step }: AppProgress): AppUpdateState => {
  const notPossible = Option.map(fault, (known): AppUpdateState => {
    return AppUpdateState.cases.NotPossible.make({
      fault: known,
    });
  });

  return Option.getOrElse(Option.firstSomeOf([notPossible, Option.map(staged, readyWith)]), Function.constant<AppUpdateState>(step));
};
