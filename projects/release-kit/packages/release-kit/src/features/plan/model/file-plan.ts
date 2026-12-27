import { Array, Function, Option, Record, Result, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedFiles, ObservedFilesVersion, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { planCurrent, planEarlier } from '#src/features/plan/model/file-version-plan.ts';
import { combined, type FilePlan, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { filesTargetOf, releasesVersions, requireFilesLane } from '#src/features/plan/model/release-lanes.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * The lane whose environment a version's Deployment is in, so that the version stays in the lane it was released into
 * whatever the configuration says since.
 */
const deployedLane = (config: ReleaseConfig, observed: ObservedFilesVersion) => {
  return Option.flatMap(observed.deployment, ({ environment }) => {
    return Array.findFirst(Record.keys(config.lanes), (lane) => {
      return laneEnvironment(config.name, lane) === environment;
    });
  });
};

/**
 * What the plan does about a target's manifest version: in the lane its Deployment is in, else the one the version is
 * released into ({@link requireFilesLane}), or the notices that say why it has none.
 */
const planManifestVersion = (config: ReleaseConfig, state: ObservedState, target: ObservedFiles): FilePlan => {
  const declared = Result.fromOption(filesTargetOf(config, target.workspace), Array.empty<string>);

  const lane = Option.match(deployedLane(config, target), {
    onNone: () => {
      return Result.flatMap(declared, (found) => {
        return requireFilesLane(config, found, target.version);
      });
    },
    onSome: Result.succeed,
  });

  return Result.match(lane, {
    onFailure: (notices) => {
      return onlyNoting(...notices);
    },
    onSuccess: (found) => {
      return planCurrent(
        {
          config,
          lane: found,
          observed: target,
          target,
        },
        state,
      );
    },
  });
};

/**
 * What the plan does about one `files` target: its earlier versions, then its manifest's, with the publications oldest
 * first, so that the newest ends as its lane's intended release and with the latest badge.
 */
const planTarget = (config: ReleaseConfig, state: ObservedState) => {
  return (target: ObservedFiles): FilePlan => {
    const earlier = Array.map(target.earlier, (observed) => {
      return Option.match(deployedLane(config, observed), {
        onNone: Function.constant(NO_FILES),
        onSome: (lane) => {
          return planEarlier({
            config,
            lane,
            observed,
            target,
          });
        },
      });
    });

    const plan = Array.reduce([...earlier, planManifestVersion(config, state, target)], NO_FILES, combined);

    return Struct.evolve(plan, {
      filePublications: Array.sortWith(Struct.get('version'), VersionOrder),
    });
  };
};

/**
 * What a run does about the Project's `files` targets, pure: an event that releases versions releases each target's
 * manifest version and publishes every version whose files are all attached ({@link planTarget}).
 */
export const planFiles = (config: ReleaseConfig, state: ObservedState, event: ReleaseEvent): FilePlan => {
  if (!releasesVersions(config, event, state.defaultBranch)) {
    return NO_FILES;
  }

  return Array.reduce(Array.map(state.files, planTarget(config, state)), NO_FILES, combined);
};

/**
 * A plan with a file plan's releases, publications and notices added.
 */
export const withFiles = <Plan extends FilePlan>(plan: Plan, files: FilePlan): Plan => {
  const added = combined(plan, files);

  return {
    ...plan,
    filePublications: added.filePublications,
    fileReleases: added.fileReleases,
    notices: added.notices,
  };
};
