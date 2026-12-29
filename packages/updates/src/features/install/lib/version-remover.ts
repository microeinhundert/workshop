import { Array, Effect, Queue, SubscriptionRef, Tuple } from 'effect';

import { installedNumbers, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { orLeft, removeVersions } from '#src/features/install/api/library-clearing.ts';
import { dispensable } from '#src/features/install/lib/crash-guard.ts';
import type { Installation } from '#src/features/install/lib/installation.ts';
import { outdatedIn, withoutVersions } from '#src/features/install/model/version-library.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Takes the Versions that nothing needs any more out of the library, so that no start takes
 * one of them from then on, and gives them. There are none while the disk does not say which
 * Version works: a restart would then find neither that nor the Version to go back to.
 */
const takeOutdated = ({ library }: Installation, onDisk: readonly VersionNumber[], working: VersionNumber) => {
  return SubscriptionRef.modify(library, (current) => {
    if (!current.isHistoryKept) {
      return Tuple.make(Array.empty<VersionNumber>(), current);
    }

    const outdated = outdatedIn(current, onDisk, working);

    return Tuple.make(outdated, withoutVersions(current, outdated));
  });
};

/**
 * Removes the Versions that nothing needs any more now that one works. A crash
 * of it is reported, and what was to be removed stays until one works again.
 */
const removeAfter = Effect.fnUntraced(
  function* <Listed extends Version>(installation: Installation, stored: StoredProduct<Listed>, working: VersionNumber) {
    const onDisk = yield* installedNumbers(stored);
    const outdated = yield* takeOutdated(installation, onDisk, working);

    yield* removeVersions(outdated);
  },
  orLeft,
  dispensable,
);

/**
 * Removes the Versions that nothing needs any more each time one is said to work, for as long as it runs.
 */
export const removeOutdated = <Listed extends Version>(installation: Installation, stored: StoredProduct<Listed>) => {
  const removeOnce = Effect.flatMap(Queue.take(installation.worked), (working) => {
    return removeAfter(installation, stored, working);
  });

  return Effect.forever(removeOnce);
};
