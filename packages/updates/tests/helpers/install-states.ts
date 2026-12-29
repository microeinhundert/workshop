import { Array, Option, Result, Stream } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';

/**
 * Whether an installation has come to its end, for now or for good.
 */
const isSettled = InstallState.isAnyOf(['Failed', 'Installed']);

/**
 * The states of an installation up to its end, the last one the end.
 */
export const statesToEnd = ({ changes }: VersionInstall) => {
  return Stream.runCollect(Stream.takeUntil(changes, isSettled));
};

/**
 * The kinds of some states, each once where it repeats.
 */
export const kindsOf = (states: readonly InstallState[]) => {
  return Array.dedupeAdjacent(
    Array.map(states, ({ _tag }) => {
      return _tag;
    }),
  );
};

/**
 * The failure an installation ended with, none where it did not fail.
 */
export const failureOf = (states: readonly InstallState[]) => {
  return Array.last(states).pipe(
    Option.filter(InstallState.guards.Failed),
    Option.map(({ failure }) => {
      return failure;
    }),
  );
};

/**
 * The tag of the failure an installation ended with, none where it did not fail.
 */
export const failureTag = (states: readonly InstallState[]) => {
  return Option.map(failureOf(states), ({ _tag }) => {
    return _tag;
  });
};

/**
 * How many bytes had arrived at each report of a download.
 */
export const receivedOf = (states: readonly InstallState[]) => {
  return Array.filterMap(states, (state) => {
    if (InstallState.guards.Downloading(state)) {
      return Result.succeed(state.received);
    }

    return Result.failVoid;
  });
};
