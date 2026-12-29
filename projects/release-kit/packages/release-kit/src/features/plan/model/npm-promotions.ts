import { Array, Function, Option, Order, pipe, Predicate, Record } from 'effect';

import type { Lane, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { isFinishedIn } from '#src/features/plan/model/lane-history.ts';
import { effectiveIntended, laneDeploy, type LaneDeploy, type LaneSettled, type NpmLane, npmLanes } from '#src/features/plan/model/npm-lane-moves.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * What promoting along a target's `after` chains makes: deployments of lanes without approval, made in the run, and
 * Deployments awaiting a manual run's sign-off for lanes with it.
 */
interface Promotions {
  readonly deploys: readonly LaneDeploy[];
  readonly signOffs: readonly LaneDeploy[];
}

/**
 * The promotions so far, with the versions the run settles in their lanes by then.
 */
interface PromotionsSoFar extends Promotions {
  readonly settled: readonly LaneSettled[];
}

/**
 * No promotions.
 */
const NO_PROMOTIONS: Promotions = {
  deploys: [],
  signOffs: [],
};

/**
 * How many `after` links lead from a lane to the head of its chain.
 */
const chainDepth = (config: ReleaseConfig, lane: Lane): number => {
  const previous = Option.flatMap(Option.fromUndefinedOr(lane.after), (after) => {
    return Record.get(config.lanes, after);
  });

  return Option.match(previous, {
    onNone: Function.constant(0),
    onSome: (found) => {
      return 1 + chainDepth(config, found);
    },
  });
};

/**
 * Whether a version is newer than a lane's intended release, or the lane has none.
 */
const isNewerThan = (intended: Option.Option<string>) => {
  return (version: string) => {
    return Option.match(intended, {
      onNone: Function.constTrue,
      onSome: (current) => {
        return VersionOrder(version, current) > 0;
      },
    });
  };
};

/**
 * The promotion of a target into one lane of a chain: the intended release of the lane before it, where no Deployment
 * of that version in the lane is finished (whatever became of it; an open one is a promotion still to finish), it is
 * newer than the lane's own intended release and the registry has published it.
 */
const promotionInto = (observed: ObservedNpmTarget, lanes: readonly NpmLane[], settled: readonly LaneSettled[]) => {
  return (lane: NpmLane) => {
    const intended = effectiveIntended(observed, lane, settled);

    return pipe(
      Array.findFirst(lanes, (candidate) => {
        return candidate.name === lane.lane.after;
      }),
      Option.flatMap((previous) => {
        return effectiveIntended(observed, previous, settled);
      }),
      Option.filter(isNewerThan(intended)),
      Option.filter((version) => {
        return Array.contains(observed.published, version);
      }),
      Option.filter((version) => {
        return !isFinishedIn(observed.deployments, lane.history, version);
      }),
      Option.map((version) => {
        return laneDeploy(lane, version, intended);
      }),
    );
  };
};

/**
 * Adds a lane's promotion ({@link promotionInto}) to the promotions so far: without
 * approval it is deployed in the run, and settles there for the lanes after it; with
 * approval it awaits a manual run's sign-off, listed on every run until it is given.
 */
const promoteInto = (observed: ObservedNpmTarget, lanes: readonly NpmLane[]) => {
  return (sofar: PromotionsSoFar, lane: NpmLane): PromotionsSoFar => {
    return Option.match(promotionInto(observed, lanes, sofar.settled)(lane), {
      onNone: Function.constant(sofar),
      onSome: (deploy) => {
        if (lane.lane.approval) {
          return {
            ...sofar,
            signOffs: Array.append(sofar.signOffs, deploy),
          };
        }

        return {
          deploys: Array.append(sofar.deploys, deploy),
          settled: Array.append(sofar.settled, deploy),
          signOffs: sofar.signOffs,
        };
      },
    });
  };
};

/**
 * The `release` lanes of a target that follow another, from the heads of their chains down.
 */
const chainedLanes = (config: ReleaseConfig, lanes: readonly NpmLane[]) => {
  return pipe(
    lanes,
    Array.filter((lane) => {
      return lane.lane.source === 'release' && Predicate.isNotUndefined(lane.lane.after);
    }),
    Array.sortWith((lane) => {
      return chainDepth(config, lane.lane);
    }, Order.Number),
  );
};

/**
 * The promotions of an observed npm target along its `after` chains ({@link promoteInto}),
 * lane by lane from the head of each chain, given the versions the run settles before.
 */
export const promotions = (config: ReleaseConfig, observed: ObservedNpmTarget, settled: readonly LaneSettled[]): Promotions => {
  return Option.match(npmTargetOf(config, observed.workspace), {
    onNone: Function.constant(NO_PROMOTIONS),
    onSome: (target) => {
      const lanes = npmLanes(config, target);

      const promoted = Array.reduce(
        chainedLanes(config, lanes),
        {
          ...NO_PROMOTIONS,
          settled,
        },
        promoteInto(observed, lanes),
      );

      return {
        deploys: promoted.deploys,
        signOffs: promoted.signOffs,
      };
    },
  });
};
