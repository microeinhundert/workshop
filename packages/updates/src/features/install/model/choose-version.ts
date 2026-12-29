import { Array, Function, Option, pipe } from 'effect';

import { isNewer, type NumberedVersion, pickNewest } from '#src/features/install/model/pick-version.ts';
import { hasWorked, isDamaged, isRefused, refusedOf, type VersionHistory } from '#src/features/install/model/version-history.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Whether a Version is newer than every one that did not start.
 * An older one is no way on from there: it is only gone back to.
 */
const isPastRefused = (history: VersionHistory) => {
  return ({ version }: NumberedVersion) => {
    return Array.every(refusedOf(history), (other) => {
      return isNewer(version, other);
    });
  };
};

/**
 * Whether a Version has not been tried in vain.
 */
const isUnrefused = (history: VersionHistory) => {
  return ({ version }: NumberedVersion) => {
    return !isRefused(history, version);
  };
};

/**
 * The installed Version that starts next, none while there is none: the newest one, and where that
 * one did not start the newest that has worked. Where none has, it is one nothing is known of, as
 * one that was installed before there was a history. One that did not start is started again only
 * where there is no other, since a person is never left without the product by what is known of it.
 */
export const chooseToStart = <Installed extends NumberedVersion>(installed: readonly Installed[], history: VersionHistory) => {
  return Option.firstSomeOf([
    pickNewest(installed, isPastRefused(history)),
    pickNewest(installed, ({ version }) => {
      return hasWorked(history, version);
    }),
    pickNewest(installed, isUnrefused(history)),
    pickNewest(installed, Function.constTrue),
  ]);
};

/**
 * The listed Version to fetch where none is installed, none where none is listed.
 * One that did not start is fetched again only where the source has no other.
 */
export const chooseToInstall = <Listed extends Version>(listed: readonly Listed[], history: VersionHistory) => {
  return pipe(
    pickNewest(listed, isUnrefused(history)),
    Option.orElse(() => {
      return pickNewest(listed, Function.constTrue);
    }),
  );
};

/**
 * The listed Version to update to, none where there is none: the newest that is newer than the one in use and than
 * every one that did not start, and whose archive is not damaged at the source.
 */
export const chooseToUpdate = <Listed extends Version>(listed: readonly Listed[], inUse: VersionNumber, history: VersionHistory) => {
  const whole = Array.filter(listed, ({ sha256 }) => {
    return !isDamaged(history, sha256);
  });

  const isPast = isPastRefused(history);

  return pickNewest(whole, (candidate) => {
    return isNewer(candidate.version, inUse) && isPast(candidate);
  });
};
