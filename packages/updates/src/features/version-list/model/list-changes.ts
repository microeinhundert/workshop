import { Array, Predicate, Result } from 'effect';

import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * What tells one Version of a list from every other one.
 */
export type VersionPlace = Pick<Version, 'platform' | 'version'>;

/**
 * Whether a Version is the one at a place.
 */
const isAt = ({ platform, version }: VersionPlace): Predicate.Predicate<VersionPlace> => {
  return (other) => {
    return other.platform === platform && other.version === version;
  };
};

/**
 * What a place is called in a message.
 */
const placeName = ({ platform, version }: VersionPlace) => {
  return `${version} for ${platform}`;
};

/**
 * Checks that the list has no Version at a place yet, or says in words that it has. The one there is never replaced:
 * an app that has installed it keeps it, so two builds under one number would be out there.
 */
export const requireFreePlace = (versions: readonly VersionPlace[], place: VersionPlace) => {
  if (Array.some(versions, isAt(place))) {
    return Result.fail(`names ${placeName(place)} already. Give the new build a number of its own`);
  }

  return Result.succeed(place);
};

/**
 * The Versions of a list without the one at a place, or in words that there is none.
 */
export const requireWithout = <Listed extends Version>(versions: readonly Listed[], place: VersionPlace) => {
  if (!Array.some(versions, isAt(place))) {
    return Result.fail(`does not name ${placeName(place)}`);
  }

  return Result.succeed(Array.filter(versions, Predicate.not(isAt(place))));
};
