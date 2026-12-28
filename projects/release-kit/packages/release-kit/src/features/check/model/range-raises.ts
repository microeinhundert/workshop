import { Array, Function, Option, pipe, Result, SemVer, SemVerRange, String } from 'effect';

import { isRaisedVersion, partialVersion } from '#src/features/check/model/version-raises.ts';

/**
 * A version inside a range, with the prerelease it may carry.
 */
const VERSION = /\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?/gu;

/**
 * The prerelease of a version inside a range; the dash of a hyphen range (`1.2.0 - 2.0.0`) stands before a space.
 */
const PRERELEASE = /-[0-9A-Za-z.-]+/gu;

/**
 * The start of a dependency installed under another name (`npm:<package>@<range>`), up to its range.
 */
const ALIAS = /^npm:(?:@[^/@]+\/)?[^/@]+@/u;

/**
 * What a dependency's value installs in place of the package it is named for, the empty text where it names none.
 */
const aliasOf = (value: string) => {
  return pipe(String.match(value, ALIAS), Option.flatMap(Array.head), Option.getOrElse(Function.constant('')));
};

/**
 * How a range is written, whatever its versions: its operators, its alternatives, and how many parts each version has.
 */
const formOf = (range: string) => {
  return pipe(range, String.replaceAll(PRERELEASE, ''), String.replaceAll(/\d+/gu, '0'));
};

/**
 * Whether a text is a range of versions of the registry, and no dist-tag, URL or folder.
 */
const isRange = (text: string) => {
  return Result.isSuccess(SemVerRange.parse(text));
};

/**
 * The versions a range names, in order; none where one is malformed.
 */
const versionsOf = (range: string) => {
  return pipe(
    String.matchAll(range, VERSION),
    Array.fromIterable,
    Array.map(([version]) => {
      return partialVersion(version);
    }),
    Option.all,
  );
};

/**
 * The versions at one place of a range, before and after.
 */
type Place = readonly [before: SemVer.SemVer, after: SemVer.SemVer];

/**
 * Whether the version at a place is raised.
 */
const isRaisedPlace = ([before, after]: Place) => {
  return isRaisedVersion(before, after);
};

/**
 * Whether the version at a place is the same, or raised.
 */
const isKeptPlace = ([before, after]: Place) => {
  return SemVer.Equivalence(before, after) || isRaisedVersion(before, after);
};

/**
 * Whether the places of a range raise at least one version, and keep or raise the others.
 */
const raisesPlaces = (places: readonly Place[]) => {
  if (!Array.some(places, isRaisedPlace)) {
    return false;
  }

  return Array.every(places, isKeptPlace);
};

/**
 * Whether a dependency's value only raises versions: both are ranges of the registry, for the same package and written
 * the same way, no version of the second is lower than the first's and at least one is higher. Any other value (a
 * dist-tag, a URL, a folder, a `workspace:` range) says where the package comes from, so a change of it is no raise.
 */
export const isRaisedRange = (before: string, after: string) => {
  const alias = aliasOf(before);

  if (alias !== aliasOf(after)) {
    return false;
  }

  const old = String.slice(before, alias.length);
  const current = String.slice(after, alias.length);

  if (formOf(old) !== formOf(current) || !isRange(old) || !isRange(current)) {
    return false;
  }

  return pipe(
    Option.all([versionsOf(old), versionsOf(current)]),
    Option.exists(([oldVersions, currentVersions]) => {
      return raisesPlaces(Array.zip(oldVersions, currentVersions));
    }),
  );
};
