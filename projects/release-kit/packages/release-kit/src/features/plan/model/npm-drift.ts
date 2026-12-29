import { Array, Function, Option, pipe, Record, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { newestState } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion, openDeployment } from '#src/features/plan/model/lane-history.ts';
import { type Drift, DriftSchema, type LaneSettled, type NpmLane, npmLanes, settlesIn } from '#src/features/plan/model/npm-lane-moves.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';

/**
 * What a run finds about its lanes' dist-tags: the drift it corrects, and the notices of lanes it leaves alone.
 */
interface LaneDrift {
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
 * How a maintainer deploys the release a lane should run.
 */
const deployFix = (lane: NpmLane) => {
  return `deploy the release it should run with a manual run of the release workflow (\`target\` ${lane.target.workspace}, \`version\`, \`lane\` ${lane.name}) or \`release-kit deploy\``;
};

/**
 * A notice of a lane whose dist-tag release-kit leaves alone,
 * since it never guesses: what is wrong, then what clears it.
 */
const leftAlone = (lane: NpmLane, notice: string): LaneDrift => {
  return {
    drift: [],
    notices: [`The \`${lane.name}\` lane of ${lane.target.workspace} ${notice}.`],
  };
};

/**
 * The version the dist-tag carrying a lane points at where a Deployment of it in the lane is still `in_progress`, the
 * state a deployment is in while it moves the dist-tag: one cut off after the move, which its rerun finishes, so no
 * other run moves the dist-tag back. A `pending` Deployment (staged, or awaiting a sign-off) never moved it.
 */
const unfinishedAt = (observed: ObservedNpmTarget, lane: NpmLane, current: Option.Option<string>) => {
  return Option.filter(current, (version) => {
    return pipe(openDeployment(observed.deployments, lane.history, version), Option.flatMap(newestState), Option.contains('in_progress'));
  });
};

/**
 * The correction of a lane whose dist-tag points elsewhere than its intended release, or nowhere.
 */
const correction = (lane: NpmLane, intended: string, current: Option.Option<string>): Drift => {
  const pointed = Option.match(current, {
    onNone: Function.constant({}),
    onSome: (version) => {
      return {
        current: version,
      };
    },
  });

  return DriftSchema.make({
    ...pointed,
    distTag: lane.distTag,
    intended,
    lane: lane.name,
    workspace: lane.target.workspace,
  });
};

/**
 * The drift of a lane with an intended release: none where the dist-tag points at it; a correction where it points
 * elsewhere or nowhere; only a notice where the intended version left the registry, or where the dist-tag points at a
 * version whose Deployment in the lane is unfinished ({@link unfinishedAt}).
 */
const driftFrom = (observed: ObservedNpmTarget, lane: NpmLane) => {
  return (intended: string): LaneDrift => {
    const current = Record.get(observed.distTags, lane.distTag);

    if (!Array.contains(observed.published, intended)) {
      return leftAlone(lane, `intends ${intended}, which is no longer on the registry, so its dist-tag \`${lane.distTag}\` is left as it is: ${deployFix(lane)}`);
    }

    if (Option.contains(current, intended)) {
      return NO_DRIFT;
    }

    const unfinished = unfinishedAt(observed, lane, current);

    if (Option.isSome(unfinished)) {
      return leftAlone(lane, `has an unfinished Deployment of ${unfinished.value}, so its dist-tag \`${lane.distTag}\` is left at ${unfinished.value}: rerun the run that started it to finish it, which GitHub allows for 30 days, or ${deployFix(lane)}`);
    }

    return {
      drift: [correction(lane, intended, current)],
      notices: [],
    };
  };
};

/**
 * The drift of one lane of a target ({@link driftFrom}); only a notice
 * where the lane has no intended release yet its dist-tag points somewhere.
 */
const driftOf = (observed: ObservedNpmTarget, lane: NpmLane): LaneDrift => {
  return Option.match(intendedVersion(observed.deployments, lane.history), {
    onNone: () => {
      return Option.match(Record.get(observed.distTags, lane.distTag), {
        onNone: Function.constant(NO_DRIFT),
        onSome: (version) => {
          return leftAlone(lane, `has no intended release (no successful Deployment), so its dist-tag \`${lane.distTag}\` is left at ${version}: ${deployFix(lane)}`);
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
