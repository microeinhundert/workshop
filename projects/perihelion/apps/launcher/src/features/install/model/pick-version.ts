import type { Platform } from '@microeinhundert/updates';
import { Array, Option, Order, Result, SemVer } from 'effect';

import type { StageVersion } from '#src/features/install/model/stage-version.ts';

/**
 * What the Launcher needs of a Version: the machine it runs on, and the version of the Remote Control API the Launcher
 * speaks.
 */
export interface VersionNeeds {
  readonly apiVersion: number;
  readonly platform: Platform;
}

/**
 * A Version with its number as one that can be compared.
 */
interface RankedVersion {
  readonly rank: SemVer.SemVer;
  readonly version: StageVersion;
}

/**
 * Orders Versions by their numbers, the older first.
 */
const byRank = Order.mapInput(SemVer.Order, ({ rank }: RankedVersion) => {
  return rank;
});

/**
 * The newest Version the Launcher can drive on this machine, none where none of them fits.
 */
export const pickNewest = (versions: readonly StageVersion[], { apiVersion, platform }: VersionNeeds): Option.Option<StageVersion> => {
  const ranked = Array.filterMap(versions, (version): Result.Result<RankedVersion, unknown> => {
    if (version.apiVersion !== apiVersion || version.platform !== platform) {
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
    return Option.some(Array.max(ranked, byRank).version);
  }

  return Option.none();
};
