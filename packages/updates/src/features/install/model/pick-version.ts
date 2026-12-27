import { Array, Option, Order, type Predicate, Result, SemVer } from 'effect';

import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * A Version with its number as one that can be compared.
 */
interface RankedVersion<Listed extends Version> {
  readonly rank: SemVer.SemVer;
  readonly version: Listed;
}

/**
 * Orders Versions by their numbers, the older first.
 */
const byRank = Order.mapInput(SemVer.Order, ({ rank }: RankedVersion<Version>) => {
  return rank;
});

/**
 * The newest of the Versions that fit, none where none of them does.
 */
export const pickNewest = <Listed extends Version>(versions: readonly Listed[], isFitting: Predicate.Predicate<Listed>): Option.Option<Listed> => {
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
