import { Array, Function, Option, Order, pipe, Predicate, Record, Result, Schema, Struct } from 'effect';

import { LaneNameSchema, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { isOpen, laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { finishedIn, intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { opensGate } from '#src/features/plan/model/release-gate.ts';
import { filesTargetOf, releasesVersions, requireFilesLane } from '#src/features/plan/model/release-lanes.ts';
import { heldNotice, trainNotice } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { RecordedFileSchema } from '#src/shared/model/github-records.ts';

/**
 * The release of a `files` target's manifest version a run makes: tagged and drafted from the run's commit in its lane,
 * and the release files the workflow builds that its draft still lacks, by their names at the version.
 */
export const FileReleaseSchema = Schema.Struct({
  commit: Schema.NonEmptyString,
  files: Schema.Array(Schema.NonEmptyString),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A file release.
 */
export type FileRelease = typeof FileReleaseSchema.Type;

/**
 * The publication of a version of a `files` target whose gate is open: the release files its Deployment records, its
 * lane, and `newer`, the lane's intended release where that is a newer version, which then stays the intended one.
 */
export const FilePublicationSchema = Schema.Struct({
  files: Schema.Array(RecordedFileSchema),
  lane: LaneNameSchema,
  newer: Schema.NonEmptyString.pipe(Schema.optionalKey),
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A file publication.
 */
export type FilePublication = typeof FilePublicationSchema.Type;

/**
 * What a plan does about the Project's `files` targets: the versions it builds, tags, drafts and attaches files to, the
 * complete drafts it publishes, and the notices a person should read.
 */
interface FilePlan {
  readonly filePublications: readonly FilePublication[];
  readonly fileReleases: readonly FileRelease[];
  readonly notices: readonly string[];
}

/**
 * The plan of no work on files, with which every plan starts.
 */
export const NO_FILES: FilePlan = {
  filePublications: [],
  fileReleases: [],
  notices: [],
};

/**
 * A plan that only notes something.
 */
const noted = (...notices: readonly string[]): FilePlan => {
  return {
    ...NO_FILES,
    notices,
  };
};

/**
 * A version of a `files` target in its lane.
 */
interface VersionInLane {
  readonly config: ReleaseConfig;
  readonly lane: string;
  readonly observed: ObservedFilesVersion;
  readonly target: ObservedFiles;
}

/**
 * How a notice names a version.
 */
const labelOf = ({ observed, target }: VersionInLane) => {
  return `${target.workspace} ${observed.version}`;
};

/**
 * The names of the files a release lacks, in the order of the configuration.
 */
const lackedFiles = (files: readonly ObservedFile[]) => {
  return Array.filterMap(files, ({ name, whole }) => {
    if (whole) {
      return Result.failVoid;
    }

    return Result.succeed(name);
  });
};

/**
 * Where the Deployments of a version's target in its lane are.
 */
const historyOf = ({ config, lane, target }: VersionInLane) => {
  return {
    environment: laneEnvironment(config.name, lane),
    workspace: target.workspace,
  };
};

/**
 * The lane's intended release, where it is newer than a version, which then does not take its place.
 */
const newerIntended = (version: VersionInLane) => {
  const newer = pipe(intendedVersion(version.target.deployments, historyOf(version)), Option.filter(Order.isGreaterThan(VersionOrder)(version.observed.version)));

  return Option.match(newer, {
    onNone: Function.constant({}),
    onSome: (intended) => {
      return {
        newer: intended,
      };
    },
  });
};

/**
 * What a version's release and its publication both name.
 */
const releaseFields = ({ lane, observed, target }: VersionInLane) => {
  return {
    lane,
    prerelease: Option.isSome(preTagOf(observed.version)),
    tag: observed.tag.name,
    version: observed.version,
    workspace: target.workspace,
  };
};

/**
 * The plan that publishes a version, or finishes its publication.
 */
const publishing = (version: VersionInLane): FilePlan => {
  const publication: FilePublication = {
    ...newerIntended(version),
    ...releaseFields(version),
    files: Array.map(version.observed.files, Struct.pick(['builder', 'name'])),
  };

  return {
    ...NO_FILES,
    filePublications: [publication],
  };
};

/**
 * The plan of a version whose GitHub Release is published: its publication is finished where its Deployment is still
 * open; one without an open Deployment is left alone, released before its workspace had the target. One published
 * without a file, by a person, stays as it is, since a published release never changes.
 */
const planPublished = (version: VersionInLane): FilePlan => {
  if (!Option.exists(version.observed.deployment, isOpen)) {
    return NO_FILES;
  }

  if (!opensGate(version.observed)) {
    return noted(`${labelOf(version)} is published without ${Array.join(lackedFiles(version.observed.files), ', ')}, and nothing is attached to a published GitHub Release: release a new version, which carries every file.`);
  }

  return publishing(version);
};

/**
 * Whether a version's one GitHub Release is a draft whose gate is open ({@link opensGate}). A second release on the tag
 * is someone else's, so the version is released again, whose steps refuse it naming both.
 */
const readyToPublish = ({ observed }: VersionInLane) => {
  return observed.releases.length === 1 && opensGate(observed);
};

/**
 * The plan of a version still to be settled, where it is no longer up to the run to build it: nothing where its lane is
 * done with it or it was rejected, {@link planPublished}, or its publication where its draft is complete. None where
 * the version is unfinished.
 */
const planSettled = (version: VersionInLane): Option.Option<FilePlan> => {
  const { observed, target } = version;

  if (observed.rejected) {
    return Option.some(noted(`${labelOf(version)} was rejected, so its files are never released.`));
  }

  if (finishedIn(target.deployments, historyOf(version), observed.version)) {
    return Option.some(NO_FILES);
  }

  if (Array.some(observed.releases, Predicate.not(Struct.get('draft')))) {
    return Option.some(planPublished(version));
  }

  if (readyToPublish(version)) {
    return Option.some(publishing(version));
  }

  return Option.none();
};

/**
 * Why a version without a tag is not released yet: the pending changesets bump its workspace, or its Project is in a
 * prerelease train.
 */
const heldBack = ({ config, observed, target }: VersionInLane, bumped: readonly string[]) => {
  if (Option.isSome(observed.tag.commit)) {
    return Option.none<string>();
  }

  if (Array.contains(bumped, target.workspace)) {
    return Option.some(heldNotice(`${target.workspace} ${observed.version}`, target.workspace));
  }

  return trainNotice(config, {
    version: observed.version,
    workspace: target.workspace,
  });
};

/**
 * What the plan does about a target's manifest version in its lane: {@link planSettled}, else its release from the
 * run's commit with the files its draft lacks, unless it is held back ({@link heldBack}).
 */
const planCurrent = (version: VersionInLane, state: ObservedState): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    return Option.match(heldBack(version, state.bumped), {
      onNone: (): FilePlan => {
        return {
          ...NO_FILES,
          fileReleases: [
            {
              ...releaseFields(version),
              commit: state.commit,
              files: lackedFiles(version.observed.files),
            },
          ],
        };
      },
      onSome: noted,
    });
  });
};

/**
 * What the plan does about a version older than the manifest's whose Deployment is open: {@link planSettled}, or a
 * notice of what keeps it from being published: a second GitHub Release on its tag, or the files it lacks, which only
 * the run of its own commit builds.
 */
const planEarlier = (version: VersionInLane): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    const { releases, tag } = version.observed;

    if (releases.length > 1) {
      return noted(`${labelOf(version)} has ${releases.length} GitHub Releases on ${tag.name}, so it is not published: delete the extra ones, keeping the one that is this release's.`);
    }

    return noted(`${labelOf(version)} still lacks ${Array.join(lackedFiles(version.observed.files), ', ')} on its draft GitHub Release: rerun the run that released it, whose commit its files are built from.`);
  });
};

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
      return noted(...notices);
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
 * Two file plans as one.
 */
const combined = (one: FilePlan, other: FilePlan): FilePlan => {
  return {
    filePublications: Array.appendAll(one.filePublications, other.filePublications),
    fileReleases: Array.appendAll(one.fileReleases, other.fileReleases),
    notices: Array.appendAll(one.notices, other.notices),
  };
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
