import { Array, Function, Option, Record, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { type Drift, type LaneSettled, type NpmLane, npmLanes, settlesIn } from '#src/features/plan/model/lane-moves.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';

/**
 * What a run finds about its lanes' dist-tags: the drift it corrects, and the notices of lanes it leaves alone.
 */
export interface LaneDrift {
  readonly drift: readonly Drift[];
  readonly notices: readonly string[];
}

/**
 * No drift and no notice.
 */
const NO_DRIFT: LaneDrift = {
  drift: [],
  notices: [],
};

/**
 * A notice of a lane whose dist-tag release-kit leaves alone, since it never guesses: what is wrong, then how a
 * maintainer deploys the release the lane should run.
 */
const leftAlone = (observed: ObservedNpmTarget, lane: NpmLane, problem: string): LaneDrift => {
  const fix = `deploy the release it should run with a manual run of the release workflow (\`target\` ${observed.workspace}, \`version\`, \`lane\` ${lane.name}) or \`release-kit deploy\``;

  return {
    drift: [],
    notices: [`The \`${lane.name}\` lane of ${observed.workspace} ${problem}: ${fix}.`],
  };
};

/**
 * The correction of a lane whose dist-tag points elsewhere than its intended release, or nowhere.
 */
const correction = (lane: NpmLane, intended: string, current: Option.Option<string>): Drift => {
  const drift: Drift = {
    distTag: lane.distTag,
    intended,
    lane: lane.name,
    workspace: lane.target.workspace,
  };

  return Option.match(current, {
    onNone: Function.constant(drift),
    onSome: (version) => {
      return {
        ...drift,
        current: version,
      };
    },
  });
};

/**
 * The drift of a lane with an intended release: none where the dist-tag points at it; a correction where it points
 * elsewhere or nowhere; only a notice where the intended version left the registry.
 */
const driftFrom = (observed: ObservedNpmTarget, lane: NpmLane) => {
  return (intended: string): LaneDrift => {
    const current = Record.get(observed.distTags, lane.distTag);

    if (!Array.contains(observed.published, intended)) {
      return leftAlone(observed, lane, `intends ${intended}, which is no longer on the registry, so its dist-tag \`${lane.distTag}\` is left as it is`);
    }

    if (Option.contains(current, intended)) {
      return NO_DRIFT;
    }

    return {
      drift: [correction(lane, intended, current)],
      notices: [],
    };
  };
};

/**
 * The drift of one lane of a target ({@link driftFrom}); only a notice where the lane has no intended release yet its
 * dist-tag points somewhere.
 */
const driftOf = (observed: ObservedNpmTarget, lane: NpmLane): LaneDrift => {
  return Option.match(intendedVersion(observed.deployments, lane.history), {
    onNone: () => {
      return Option.match(Record.get(observed.distTags, lane.distTag), {
        onNone: Function.constant(NO_DRIFT),
        onSome: (version) => {
          return leftAlone(observed, lane, `has no intended release (no successful Deployment), so its dist-tag \`${lane.distTag}\` is left at ${version}`);
        },
      });
    },
    onSome: driftFrom(observed, lane),
  });
};

/**
 * The drift of every `release` and `dispatch` lane of an observed npm target ({@link driftOf}), in any direction,
 * except the lanes where the run settles a version itself.
 */
export const laneDrift = (config: ReleaseConfig, observed: ObservedNpmTarget, settled: readonly LaneSettled[]): LaneDrift => {
  const lanes = Option.match(npmTargetOf(config, observed.workspace), {
    onNone: Function.constant([]),
    onSome: (target) => {
      return npmLanes(config, target);
    },
  });

  const found = Array.filterMap(lanes, (lane) => {
    if (Array.some(settled, settlesIn(lane))) {
      return Result.failVoid;
    }

    return Result.succeed(driftOf(observed, lane));
  });

  return {
    drift: Array.flatMap(found, (entry) => {
      return entry.drift;
    }),
    notices: Array.flatMap(found, (entry) => {
      return entry.notices;
    }),
  };
};
