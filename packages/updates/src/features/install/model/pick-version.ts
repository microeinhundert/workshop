import { Array, Option, Order, type Predicate, Result, SemVer } from 'effect';

import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * A Version by its number, whether it is a listed or an installed one.
 */
export type NumberedVersion = Pick<Version, 'version'>;

/**
 * A Version with its number as one that can be compared.
 */
interface RankedVersion<Listed extends NumberedVersion> {
  readonly rank: SemVer.SemVer;
  readonly version: Listed;
}

/**
 * Orders Versions by their numbers, the older first.
 */
const byRank = Order.mapInput(SemVer.Order, ({ rank }: RankedVersion<NumberedVersion>) => {
  return rank;
});

/**
 * Whether the first of two Versions is newer than the second.
 */
export const isNewer = (version: VersionNumber, known: VersionNumber) => {
  const ranks = Result.getSuccess(Result.all([SemVer.parse(version), SemVer.parse(known)]));

  return Option.exists(ranks, ([rank, knownRank]) => {
    return SemVer.isGreaterThan(rank, knownRank);
  });
};

/**
 * The newest of the Versions that fit, none where none of them does.
 */
export const pickNewest = <Listed extends NumberedVersion>(versions: readonly Listed[], isFitting: Predicate.Predicate<Listed>): Option.Option<Listed> => {
  const ranked = Array.filterMap(versions, (version): Result.Result<RankedVersion<Listed>, unknown> => {
    if (!isFitting(version)) {
      return Result.failVoid;
    }

    return Result.map(SemVer.parse(version.version), (rank) => {
      return {
        rank,
        version,
      };
    });
  });

  if (Array.isReadonlyArrayNonEmpty(ranked)) {
    return Option.some(Array.max<RankedVersion<Listed>>(ranked, byRank).version);
  }

  return Option.none();
};
