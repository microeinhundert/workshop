import { Array, Option, Order, Result, SemVer } from 'effect';

import type { StagePlatform, StageRelease } from '#src/features/install/model/stage-release.ts';

/**
 * What the Launcher needs of a Stage: the machine it runs on, and the version of the Remote Control API the Launcher
 * speaks.
 */
export interface StageNeeds {
  readonly apiVersion: number;
  readonly platform: StagePlatform;
}

/**
 * A release with its version as one that can be compared.
 */
interface RankedRelease {
  readonly rank: SemVer.SemVer;
  readonly release: StageRelease;
}

/**
 * Orders releases by their versions, the older first.
 */
const byRank = Order.mapInput(SemVer.Order, ({ rank }: RankedRelease) => {
  return rank;
});

/**
 * The newest release the Launcher can drive on this machine, none where none of them fits.
 */
export const pickNewest = (releases: readonly StageRelease[], { apiVersion, platform }: StageNeeds): Option.Option<StageRelease> => {
  const ranked = Array.filterMap(releases, (release): Result.Result<RankedRelease, unknown> => {
    if (release.apiVersion !== apiVersion || release.platform !== platform) {
      return Result.failVoid;
    }

    return Result.map(SemVer.parse(release.version), (rank) => {
      return {
        rank,
        release,
      };
    });
  });

  if (Array.isReadonlyArrayNonEmpty(ranked)) {
    return Option.some(Array.max(ranked, byRank).release);
  }

  return Option.none();
};
