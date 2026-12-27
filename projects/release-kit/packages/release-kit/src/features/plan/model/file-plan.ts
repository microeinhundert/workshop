import { Array, Function, Option, Result, Struct } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedFiles, ObservedFilesVersion, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { planCurrent, planEarlier } from '#src/features/plan/model/file-version-plan.ts';
import { combined, type FilePlan, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import type { FilesInLane } from '#src/features/plan/model/files-in-lane.ts';
import { deployedLane, requireVersionLane } from '#src/features/plan/model/files-lane.ts';
import { rejectedReference, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { releasesVersions } from '#src/features/plan/model/release-lanes.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * A `files` target as the plan of each of its versions sees it: every version observed of it, its manifest's first.
 */
const withVersions = (target: ObservedFiles): FilesInLane['target'] => {
  return {
    ...Struct.pick(target, ['deployments', 'workspace']),
    versions: [target, ...target.earlier],
  };
};

/**
 * What the plan does about a target's manifest version in its lane ({@link requireVersionLane}), or the notices that
 * say why it has none.
 */
const planManifestVersion = (config: ReleaseConfig, state: ObservedState, target: ObservedFiles): FilePlan => {
  return Result.match(requireVersionLane(config, target.workspace, target), {
    onFailure: (notices) => {
      return onlyNoting(...notices);
    },
    onSuccess: (found) => {
      return planCurrent(
        {
          commit: state.commit,
          config,
          lane: found,
          observed: target,
          target: withVersions(target),
        },
        state.bumped,
      );
    },
  });
};

/**
 * Whether npm holds a version of a workspace, staged or published, as far as the run sees: a job without an npm login
 * sees no staged one.
 */
const isHeldOnNpm = ({ targets }: ObservedState, workspace: string, { npmPublished, version }: ObservedFilesVersion) => {
  if (npmPublished === true) {
    return true;
  }

  return Array.some(targets, (target) => {
    if (target.workspace !== workspace) {
      return false;
    }

    return Array.some([target, ...target.earlier], (observed) => {
      return observed.version === version && Option.isSome(observed.registry);
    });
  });
};

/**
 * A `files` target as the plan of a run counts it: a version the run's `reject` input names is rejected already, so
 * that no job of the run builds or publishes it before its deploy job recorded the rejection. One whose GitHub Release
 * is published, or that npm still holds ({@link isHeldOnNpm}), is planned as it is observed, since the deploy job
 * refuses to record its rejection.
 */
const countingRejection = (state: ObservedState, target: ObservedFiles, rejection: Option.Option<VersionReference>): ObservedFiles => {
  /**
   * A version of the target as the plan counts it.
   */
  const counted = <Version extends ObservedFilesVersion>(observed: Version): Version => {
    const isNamed = Option.exists(rejection, ({ version, workspace }) => {
      return workspace === target.workspace && version === observed.version;
    });

    if (!isNamed || !Array.every(observed.releases, Struct.get('draft')) || isHeldOnNpm(state, target.workspace, observed)) {
      return observed;
    }

    return {
      ...observed,
      rejected: true,
    };
  };

  return {
    ...counted(target),
    earlier: Array.map(target.earlier, counted),
  };
};

/**
 * What the plan does about one `files` target: its earlier versions, then its manifest's, with the publications oldest
 * first, so that the newest ends with the latest badge.
 */
const planTarget = (config: ReleaseConfig, state: ObservedState) => {
  return (target: ObservedFiles): FilePlan => {
    const earlier = Array.map(target.earlier, (observed) => {
      return Option.match(deployedLane(config, observed), {
        onNone: Function.constant(NO_FILES),
        onSome: (lane) => {
          return planEarlier({
            commit: state.commit,
            config,
            lane,
            observed,
            target: withVersions(target),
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

  const rejection = rejectedReference(event);

  const plans = Array.map(state.files, (target) => {
    return planTarget(config, state)(countingRejection(state, target, rejection));
  });

  return Array.reduce(plans, NO_FILES, combined);
};

/**
 * A plan with a file plan's releases, publications, waiting versions and notices added. A notice the plan has already
 * is not said twice: a version held back is held back for every target of its workspace, with the same words.
 */
export const withFiles = <Plan extends FilePlan>(plan: Plan, files: FilePlan): Plan => {
  const added = combined(plan, files);

  return {
    ...plan,
    filePublications: added.filePublications,
    fileReleases: added.fileReleases,
    notices: Array.appendAll(plan.notices, Array.difference(files.notices, plan.notices)),
    rejectedFiles: added.rejectedFiles,
    waitingFiles: added.waitingFiles,
  };
};
