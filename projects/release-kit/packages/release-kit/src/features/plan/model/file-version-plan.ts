import { Array, Function, Option, Order, pipe, Predicate, Result, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { isOpen, laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { type FilePlan, type FilePublication, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import { finishedIn, intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { opensGate } from '#src/features/plan/model/release-gate.ts';
import { heldNotice, trainNotice } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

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
 * The plan of a version with more than one GitHub Release on its tag, of which release-kit made one: a file on either
 * counts as attached, so a person has to keep the right one first.
 */
const severalReleases = (version: VersionInLane) => {
  const { releases, tag } = version.observed;

  return onlyNoting(`${labelOf(version)} has ${releases.length} GitHub Releases on ${tag.name}, so it is not published: delete the extra ones, keeping the one that is this release's.`);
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

  if (version.observed.releases.length > 1) {
    return severalReleases(version);
  }

  if (!opensGate(version.observed)) {
    return onlyNoting(`${labelOf(version)} is published without ${Array.join(lackedFiles(version.observed.files), ', ')}, and nothing is attached to a published GitHub Release: release a new version, which carries every file.`);
  }

  return publishing(version);
};

/**
 * The plan of a version with no published GitHub Release, where it is no longer up to the run to build it: a notice of
 * a second release on its tag ({@link severalReleases}), or its publication where it is tagged and the gate of its
 * draft is open ({@link opensGate}). A draft without its tag is never published, since GitHub would then make the tag
 * itself.
 */
const planDraft = (version: VersionInLane): Option.Option<FilePlan> => {
  const { observed } = version;

  if (observed.releases.length > 1) {
    return Option.some(severalReleases(version));
  }

  if (Option.isSome(observed.tag.commit) && opensGate(observed)) {
    return Option.some(publishing(version));
  }

  return Option.none();
};

/**
 * The plan of a version still to be settled, where it is no longer up to the run to build it: nothing where its lane is
 * done with it or it was rejected, {@link planPublished}, or {@link planDraft}. None where the version is unfinished.
 */
const planSettled = (version: VersionInLane): Option.Option<FilePlan> => {
  const { observed, target } = version;

  if (observed.rejected) {
    return Option.some(onlyNoting(`${labelOf(version)} was rejected, so its files are never released.`));
  }

  if (finishedIn(target.deployments, historyOf(version), observed.version)) {
    return Option.some(NO_FILES);
  }

  if (Array.some(observed.releases, Predicate.not(Struct.get('draft')))) {
    return Option.some(planPublished(version));
  }

  return planDraft(version);
};

/**
 * Why a version without a tag is not released yet: the pending changesets bump its workspace, or its Project is in a
 * prerelease train.
 */
const heldBack = (version: VersionInLane, bumped: readonly string[]) => {
  const { config, observed, target } = version;

  if (Option.isSome(observed.tag.commit)) {
    return Option.none<string>();
  }

  if (Array.contains(bumped, target.workspace)) {
    return Option.some(heldNotice(labelOf(version), target.workspace));
  }

  return trainNotice(config, {
    version: observed.version,
    workspace: target.workspace,
  });
};

/**
 * What an unfinished version waits for that the run cannot do: its tag, where it has none, or the files it lacks, which
 * only the run of its own commit builds.
 */
const unfinished = (version: VersionInLane) => {
  const { files, tag } = version.observed;

  if (Option.isNone(tag.commit)) {
    return onlyNoting(`${labelOf(version)} was begun but has no tag ${tag.name}, so it is not published: put the tag on the commit its files are built from.`);
  }

  return onlyNoting(`${labelOf(version)} still lacks ${Array.join(lackedFiles(files), ', ')} on its GitHub Release: rerun the run that tagged ${tag.name}, whose commit its files are built from.`);
};

/**
 * Whether a version is another commit's to finish: it is tagged there, or it has files without a tag, which are of a
 * commit nobody knows, since a run tags a version before it attaches anything. The build job reads tags as every job
 * does, but no drafts, so the tag also keeps it from building again what a draft already carries; the files of a draft
 * without a tag it builds for nothing.
 */
const isOfAnotherCommit = ({ observed }: VersionInLane, commit: string) => {
  return Option.match(observed.tag.commit, {
    onNone: () => {
      return Array.some(observed.files, Struct.get('whole'));
    },
    onSome: (tagged) => {
      return tagged !== commit;
    },
  });
};

/**
 * What the plan does about a target's manifest version in its lane: {@link planSettled}, else its release from the
 * run's commit with the files its draft lacks, unless it is another commit's to finish ({@link unfinished}) or it is
 * held back ({@link heldBack}).
 */
export const planCurrent = (version: VersionInLane, state: ObservedState): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    if (isOfAnotherCommit(version, state.commit)) {
      return unfinished(version);
    }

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
      onSome: onlyNoting,
    });
  });
};

/**
 * What the plan does about a version older than the manifest's whose Deployment is open: {@link planSettled}, or a
 * notice of what keeps it from being published ({@link unfinished}).
 */
export const planEarlier = (version: VersionInLane): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    return unfinished(version);
  });
};
