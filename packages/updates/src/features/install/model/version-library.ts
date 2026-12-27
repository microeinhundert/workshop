import { Function, Option } from 'effect';

import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';

/**
 * What an installation has, and what it does to have something newer. It is one value, so that an update that arrives
 * and the start that takes it never see half of each other.
 */
export interface VersionLibrary {
  /**
   * The newest installed Version, none while there is none.
   */
  readonly installed: Option.Option<InstalledVersion>;
  /**
   * Whether the newest installed Version came as an update and has not been taken since.
   */
  readonly isUntaken: boolean;
  /**
   * What an update that is underway does, none between two of them.
   */
  readonly step: Option.Option<UpdateState>;
}

/**
 * An installation that has nothing yet.
 */
export const EMPTY_LIBRARY: VersionLibrary = {
  installed: Option.none(),
  isUntaken: false,
  step: Option.none(),
};

/**
 * What the update of an installation shows while no newer Version arrives: the one that is ready, or that it rests.
 */
const restOf = ({ installed, isUntaken }: VersionLibrary): UpdateState => {
  if (isUntaken && Option.isSome(installed)) {
    return UpdateState.cases.Ready.make({
      version: installed.value.version,
    });
  }

  return UpdateState.cases.Idle.make({});
};

/**
 * What the update of an installation shows. One that is ready stays so while a still newer Version is asked after.
 */
export const updateOf = (library: VersionLibrary): UpdateState => {
  const rest = restOf(library);

  return library.step.pipe(
    Option.filter((step) => {
      return !UpdateState.guards.Checking(step) || UpdateState.guards.Idle(rest);
    }),
    Option.getOrElse(Function.constant(rest)),
  );
};
