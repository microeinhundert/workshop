import { Array, Predicate, SemVer, String } from 'effect';

import { parsedVersion } from '#src/features/plan/model/version-order.ts';

/**
 * A version that may leave out its last parts, as a range (`^4.2`) or a tag (`v4`) names one, read with a zero for each
 * part left out; none for any other text.
 */
export const partialVersion = (text: string) => {
  const parts = String.split(text, '.');

  if (Predicate.isTupleOfAtLeast(parts, 3)) {
    return parsedVersion(text);
  }

  return parsedVersion(Array.join(Array.take([...parts, '0', '0'], 3), '.'));
};

/**
 * Whether a version raises another: it is higher, and no prerelease unless the other is one, since whoever takes
 * releases has not chosen to take prereleases.
 */
export const isRaisedVersion = (before: SemVer.SemVer, after: SemVer.SemVer) => {
  if (SemVer.isPrerelease(after) && !SemVer.isPrerelease(before)) {
    return false;
  }

  return SemVer.isLessThan(before, after);
};
