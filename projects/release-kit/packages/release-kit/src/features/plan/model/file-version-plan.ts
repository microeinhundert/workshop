import { Array, Function, Option, Order, Predicate, Result, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { isLeftOpen, laneEnvironment, releasedOnce } from '#src/features/observe/model/deployments.ts';
import type { ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { combined, type FilePlan, type FilePublication, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import { requireVersionLane } from '#src/features/plan/model/files-lane.ts';
import { lackedFiles, lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { intendedFiles } from '#src/features/plan/model/lane-history.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { opensGate, waitsForNpm } from '#src/features/plan/model/release-gate.ts';
import { heldNotice, trainNotice } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * A version of a `files` target in its lane, as a run on a commit finds it.
 */
interface VersionInLane {
  readonly commit: string;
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
 * Where the Deployments of a version's target in its lane are.
 */
const historyOf = ({ config, lane, target }: VersionInLane) => {
  return {
    environment: laneEnvironment(config.name, lane),
    workspace: target.workspace,
  };
};

/**
 * The versions of a target whose GitHub Release is published in the version's lane ({@link requireVersionLane}), though
 * no Deployment may say so yet, or at all: a run cut off between the publication and the last status, or the person who
 * published the draft, has given it the latest badge.
 */
const publishedInLane = ({ config, lane, target }: VersionInLane) => {
  return Array.filterMap([target, ...target.earlier], (observed) => {
    const isInLane = Option.contains(Result.getSuccess(requireVersionLane(config, target.workspace, observed)), lane);

    if (!isInLane || Array.every(observed.releases, Struct.get('draft'))) {
      return Result.failVoid;
    }

    return Result.succeed(observed.version);
  });
};

/**
 * The newest version the lane has, where it is newer than a version, which then takes neither its place nor the latest
 * badge: the lane's intended release, or one published and still to be recorded ({@link publishedInLane}).
 */
const newerReleased = (version: VersionInLane) => {
  const intended = Option.toArray(intendedFiles(version.target.deployments, historyOf(version)));

  const newer = Array.filter(Array.appendAll(intended, publishedInLane(version)), Order.isGreaterThan(VersionOrder)(version.observed.version));

  return Array.match(newer, {
    onEmpty: Function.constant({}),
    onNonEmpty: (versions) => {
      return {
        newer: Array.max(versions, VersionOrder),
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
 * Whether npm has published a version, as its release and what it waits for name it; nothing without an npm target.
 */
const npmFact = ({ observed }: VersionInLane) => {
  return Struct.pick(observed, ['npmPublished']);
};

/**
 * The plan that publishes a version, or finishes its publication.
 */
const publishing = (version: VersionInLane): FilePlan => {
  const publication: FilePublication = {
    ...newerReleased(version),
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
 * Whether a run still has something to clear of a rejected version: a draft on its tag, or an open Deployment of its
 * files, which beside an npm target is not the one that records the rejection.
 */
const isLeftBehind = ({ deployment, npmPublished, releases }: ObservedFilesVersion) => {
  if (Array.some(releases, Struct.get('draft'))) {
    return true;
  }

  return Predicate.isNotUndefined(npmPublished) && Option.exists(deployment, isLeftOpen);
};

/**
 * The plan of a rejected version: a notice, and what is left of it cleared ({@link isLeftBehind}). A published GitHub
 * Release stays.
 */
const planRejected = (version: VersionInLane): FilePlan => {
  const notes = onlyNoting(`${labelOf(version)} was rejected, so its files are never released.`);

  if (!isLeftBehind(version.observed)) {
    return notes;
  }

  return {
    ...notes,
    rejectedFiles: [releaseFields(version)],
  };
};

/**
 * Whether the files a version was drafted for are known: its Deployment records them, or the run is on the commit that
 * is tagged, whose configuration declares them. A version without its tag is of no known commit, and its draft is
 * never published, since GitHub would then make the tag itself.
 */
const knowsFiles = ({ commit, observed }: VersionInLane) => {
  return Option.exists(observed.tag.commit, (tagged) => {
    return Option.isSome(observed.deployment) || tagged === commit;
  });
};

/**
 * The plan of a version whose GitHub Release is published with every file: its publication finished, with a notice
 * where nobody knows whether its commit declared more ({@link knowsFiles}). One a person published before npm had the
 * version waits for npm.
 */
const planComplete = (version: VersionInLane): FilePlan => {
  if (!opensGate(version.observed)) {
    return onlyNoting(`The GitHub Release of ${labelOf(version)} was published by hand before npm published the version: approve it on npm, and the next run records the release.`);
  }

  if (!knowsFiles(version)) {
    return combined(
      onlyNoting(`${labelOf(version)} was published from another commit, before a Deployment said which files it was drafted for: it is recorded as released with those the configuration names today, though that commit may have named more.`),
      publishing(version),
    );
  }

  return publishing(version);
};

/**
 * The plan of a version whose GitHub Release is published but which no Deployment says is released: its publication is
 * finished ({@link planComplete}) where it has a Deployment, one still open or one that failed, which is tried again,
 * or carries every file, since a person may have published the draft of a run that was cut off. One with neither a
 * Deployment nor any of the files was published before its workspace had the target, and is left alone. One published
 * without a file stays as it is, since a published release never changes.
 */
const planPublished = (version: VersionInLane): FilePlan => {
  const { deployment, files, releases } = version.observed;
  const lacked = lackedFiles(files);

  if (Option.isNone(deployment) && !Array.some(files, Struct.get('whole'))) {
    return NO_FILES;
  }

  if (releases.length > 1) {
    return severalReleases(version);
  }

  if (Array.isReadonlyArrayNonEmpty(lacked)) {
    return onlyNoting(`${labelOf(version)} is published without ${Array.join(lacked, ', ')}, and nothing is attached to a published GitHub Release: release a new version, which carries every file.`);
  }

  return planComplete(version);
};

/**
 * The plan of a version with no published GitHub Release, where it is no longer up to the run to build it: a notice of
 * a second release on its tag ({@link severalReleases}), or its publication where its files are known
 * ({@link knowsFiles}) and the gate of its draft is open ({@link opensGate}).
 */
const planDraft = (version: VersionInLane): Option.Option<FilePlan> => {
  const { observed } = version;

  if (observed.releases.length > 1) {
    return Option.some(severalReleases(version));
  }

  if (knowsFiles(version) && opensGate(observed)) {
    return Option.some(publishing(version));
  }

  return Option.none();
};

/**
 * The plan of a version still to be settled, where it is no longer up to the run to build it: nothing where a
 * Deployment says it is released, {@link planRejected}, {@link planPublished}, or {@link planDraft}. None where the
 * version is unfinished.
 */
const planSettled = (version: VersionInLane): Option.Option<FilePlan> => {
  const { observed, target } = version;

  if (releasedOnce(target.deployments, observed.version)) {
    return Option.some(NO_FILES);
  }

  if (observed.rejected) {
    return Option.some(planRejected(version));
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
 * What a version of another commit without a Deployment waits for. Nobody knows what its commit declared, so even a
 * draft with every file declared today may lack one; nor whether a run of the target ever tagged it: a tag older than
 * the target has no run that builds its files, so the notice says what helps there too.
 */
const undeployed = (version: VersionInLane) => {
  const { files, tag } = version.observed;
  const lacked = lackedFiles(files);

  if (Array.isReadonlyArrayEmpty(lacked)) {
    return `${labelOf(version)} carries every file the configuration names today, but it is tagged on another commit and no Deployment says which files it was drafted for, so it is not published: rerun the run that tagged ${tag.name}.`;
  }

  return `${labelOf(version)} lacks ${Array.join(lacked, ', ')} on its GitHub Release, and no Deployment says a run got as far as releasing it: where the run that tagged ${tag.name} was cut off, rerun it; where the tag is older than the files target, release a new version, since no run builds files for this one.`;
};

/**
 * The plan of a version of another commit whose Deployment says which files it was drafted for: it waits for the files
 * of a person it lacks (`waitingFiles`), and those of the workflow only the run of its own commit builds, which a
 * notice says. It may lack some of both.
 */
const awaitingFiles = (version: VersionInLane): FilePlan => {
  const { files, tag } = version.observed;

  const waiting = Array.match(lackedFrom('person', files), {
    onEmpty: Function.constant(NO_FILES),
    onNonEmpty: (names): FilePlan => {
      return {
        ...NO_FILES,
        waitingFiles: [
          {
            ...releaseFields(version),
            ...npmFact(version),
            files: names,
          },
        ],
      };
    },
  });

  return Array.match(lackedFrom('workflow', files), {
    onEmpty: Function.constant(waiting),
    onNonEmpty: (names) => {
      return combined(waiting, onlyNoting(`${labelOf(version)} still lacks ${Array.join(names, ', ')} on its GitHub Release: rerun the run that tagged ${tag.name}, whose commit its files are built from.`));
    },
  });
};

/**
 * What an unfinished version waits for that the run cannot do: its tag, where it has none, or the files it lacks
 * ({@link awaitingFiles}); without a Deployment, {@link undeployed} says it.
 */
const unfinished = (version: VersionInLane) => {
  const { deployment, tag } = version.observed;

  if (Option.isNone(tag.commit)) {
    return onlyNoting(`${labelOf(version)} was begun but has no tag ${tag.name}, so it is not published: put the tag on the commit its files are built from.`);
  }

  if (Option.isNone(deployment)) {
    return onlyNoting(undeployed(version));
  }

  return awaitingFiles(version);
};

/**
 * Whether a version is another commit's to finish: it is tagged there, or it has files without a tag, which are of a
 * commit nobody knows, since a run tags a version before it attaches anything. The build job reads tags as every job
 * does, but no drafts, so the tag also keeps it from building again what a draft already carries; the files of a draft
 * without a tag it builds for nothing.
 */
const isOfAnotherCommit = ({ commit, observed }: VersionInLane) => {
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
 * The release of a target's manifest version from the run's commit, with the files its draft lacks.
 */
const releasing = (version: VersionInLane): FilePlan => {
  return {
    ...NO_FILES,
    fileReleases: [
      {
        ...newerReleased(version),
        ...releaseFields(version),
        ...npmFact(version),
        awaited: lackedFrom('person', version.observed.files),
        commit: version.commit,
        files: lackedFrom('workflow', version.observed.files),
      },
    ],
  };
};

/**
 * What the plan does about a target's manifest version in its lane: {@link planSettled}, else its release from the
 * run's commit ({@link releasing}), unless it is another commit's to finish ({@link unfinished}), only npm's approval
 * is left ({@link waitsForNpm}) or it is held back ({@link heldBack}).
 */
export const planCurrent = (version: VersionInLane, bumped: readonly string[]): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    if (isOfAnotherCommit(version)) {
      return unfinished(version);
    }

    if (waitsForNpm(version.observed)) {
      return NO_FILES;
    }

    return Option.match(heldBack(version, bumped), {
      onNone: () => {
        return releasing(version);
      },
      onSome: onlyNoting,
    });
  });
};

/**
 * What the plan does about a version older than the manifest's that no Deployment says is released:
 * {@link planSettled}, or what keeps it from being published ({@link unfinished}). A rejected one of which
 * nothing is left is history, and nothing is said of it.
 */
export const planEarlier = (version: VersionInLane): FilePlan => {
  if (version.observed.rejected && Array.isReadonlyArrayEmpty(version.observed.releases) && !isLeftBehind(version.observed)) {
    return NO_FILES;
  }

  return Option.getOrElse(planSettled(version), () => {
    return unfinished(version);
  });
};
