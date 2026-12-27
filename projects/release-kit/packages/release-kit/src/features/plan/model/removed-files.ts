import { Array, Function, Option, Predicate, Result, Struct } from 'effect';

import type { NamedVersion } from '#src/features/config/model/person-files.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { ObservedFilesVersion, ObservedState, RemovedFiles } from '#src/features/observe/model/observed-state.ts';
import { planEarlier } from '#src/features/plan/model/file-version-plan.ts';
import { type FilePlan, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import type { FilesInLane } from '#src/features/plan/model/files-in-lane.ts';
import { deployedLane } from '#src/features/plan/model/files-lane.ts';
import { lackedFiles } from '#src/features/plan/model/lacked-files.ts';
import { releasesFiles, requireObservedLane } from '#src/features/plan/model/release-lanes.ts';

/**
 * What a release says of the files released with it.
 */
interface FilesFact {
  /**
   * Given where it has some, left out where it has none.
   */
  readonly withFiles?: true;
}

/**
 * The versions still recorded of a removed `files` target.
 */
const recordedVersions = ({ versions }: RemovedFiles) => {
  return Array.map(versions, Struct.get('version'));
};

/**
 * Whether files are released with a version of a workspace, so that the gate of its files alone publishes its draft:
 * the configuration releases some, or it did when the version was drafted, which its Deployment of the files records
 * for as long as they are unreleased, whatever the configuration says since.
 */
export const filesFact = (config: ReleaseConfig, { removedFiles = [] }: Pick<ObservedState, 'removedFiles'>, { version, workspace }: NamedVersion): FilesFact => {
  const isRecorded = Array.some(removedFiles, (removed) => {
    return removed.workspace === workspace && Array.contains(recordedVersions(removed), version);
  });

  if (!isRecorded && !releasesFiles(config, workspace)) {
    return {};
  }

  return {
    withFiles: true,
  };
};

/**
 * Whether the configuration has any target of a workspace.
 */
export const isTargeted = ({ targets }: ReleaseConfig, workspace: string) => {
  return Array.some(targets, (target) => {
    return target.workspace === workspace;
  });
};

/**
 * The versions npm has published of a workspace without files: those a version whose files arrive late does not take
 * the latest badge from.
 */
const publishedWithoutFiles = ({ targets }: ObservedState, removed: RemovedFiles) => {
  const published = Array.flatMap(targets, (target) => {
    if (target.workspace !== removed.workspace) {
      return [];
    }

    return target.published;
  });

  return Array.difference(published, recordedVersions(removed));
};

/**
 * A lane a workspace is released into.
 */
interface LaneOfWorkspace {
  readonly lane: string;
  readonly workspace: string;
}

/**
 * Those of a workspace's versions on npm that are released into a lane.
 */
const releasedInto = (config: ReleaseConfig, { lane, workspace }: LaneOfWorkspace, versions: readonly string[]) => {
  return Array.filter(versions, (version) => {
    const found = requireObservedLane(config, {
      version,
      workspace,
    });

    return Option.exists(Result.getSuccess(found), (staging) => {
      return staging.lane === lane;
    });
  });
};

/**
 * What a run says of an unpublished version of files whose workspace has no target any more: what its draft lacks, and
 * the two ways out. A version npm may hold is given up only on npm, for which its targets have to be back.
 */
export const untargetedNotice = ({ heldByNpm, workspace }: Pick<RemovedFiles, 'heldByNpm' | 'workspace'>, { files, releases, tag, version }: ObservedFilesVersion) => {
  const draft = Array.match(lackedFiles(files), {
    onEmpty: Function.constant(`its draft GitHub Release on ${tag.name} has every file`),
    onNonEmpty: (names) => {
      return `its draft GitHub Release on ${tag.name} lacks ${Array.join(names, ', ')}`;
    },
  });

  const state = Array.isReadonlyArrayEmpty(releases) ? `it has no GitHub Release on ${tag.name}` : draft;

  const waysOut = Array.contains(heldByNpm, version)
    ? 'Put its npm and files targets back until the version is released or rejected on npm.'
    : `Put its files target back until the version is released, or give it up with a manual run’s \`reject\` input \`${workspace}@${version}\`.`;

  return `${workspace} ${version} is not published: ${state}, and the configuration has no target of ${workspace} any more. ${waysOut}`;
};

/**
 * The plan of a version of files whose workspace has no target any more: what is left of a rejected one cleared, a
 * notice of one still unpublished ({@link untargetedNotice}), and nothing for one a person published.
 */
const planUntargeted = (removed: RemovedFiles, version: FilesInLane): FilePlan => {
  const { observed } = version;

  if (observed.rejected) {
    return planEarlier(version);
  }

  if (Array.some(observed.releases, Predicate.not(Struct.get('draft')))) {
    return NO_FILES;
  }

  return onlyNoting(untargetedNotice(removed, observed));
};

/**
 * What the plan does about a version of files whose target the configuration no longer has. Its Deployment names its
 * files, its tag and its lane, so beside another target of its workspace it is finished as any earlier version is
 * ({@link planEarlier}); a workspace without a target is released no more ({@link planUntargeted}).
 */
export const planRemovedVersion = (config: ReleaseConfig, state: ObservedState, removed: RemovedFiles) => {
  return (observed: ObservedFilesVersion): FilePlan => {
    const planned = Option.map(deployedLane(config, observed), (lane) => {
      const version: FilesInLane = {
        commit: state.commit,
        config,
        lane,
        observed,
        target: {
          ...Struct.pick(removed, ['deployments', 'versions', 'workspace']),
          releasedWithoutFiles: releasedInto(
            config,
            {
              lane,
              workspace: removed.workspace,
            },
            publishedWithoutFiles(state, removed),
          ),
        },
      };

      if (!isTargeted(config, removed.workspace)) {
        return planUntargeted(removed, version);
      }

      return planEarlier(version);
    });

    return Option.getOrElse(planned, () => {
      return NO_FILES;
    });
  };
};
