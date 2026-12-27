import { Array, Function, Option, Order, Predicate, Result, Struct } from 'effect';

import { isLeftOpen, releasedOnce } from '#src/features/observe/model/deployments.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { combined, type FilePlan, type FilePublication, NO_FILES, onlyNoting } from '#src/features/plan/model/file-work.ts';
import { type FilesInLane, historyOf, labelOf, npmFact, releaseFields } from '#src/features/plan/model/files-in-lane.ts';
import { requireVersionLane } from '#src/features/plan/model/files-lane.ts';
import { lackedFiles, lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { intendedFiles } from '#src/features/plan/model/lane-history.ts';
import { opensGate, waitsForNpm } from '#src/features/plan/model/release-gate.ts';
import { isOfAnotherCommit, unfinishedFiles } from '#src/features/plan/model/unfinished-files.ts';
import { heldNotice, trainNotice } from '#src/features/plan/model/version-decision.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';

/**
 * The versions of a target whose GitHub Release is published in the version's lane ({@link requireVersionLane}), though
 * no Deployment may say so yet, or at all: a run cut off between the publication and the last status, or the person who
 * published the draft, has given it the latest badge.
 */
const publishedInLane = ({ config, lane, target }: FilesInLane) => {
  return Array.filterMap(target.versions, (observed) => {
    const isInLane = Option.contains(Result.getSuccess(requireVersionLane(config, target.workspace, observed)), lane);

    if (!isInLane || Array.every(observed.releases, Struct.get('draft'))) {
      return Result.failVoid;
    }

    return Result.succeed(observed.version);
  });
};

/**
 * The newest version the lane has, where it is newer than a version, which then takes neither its place nor the latest
 * badge: the lane's intended release, one published and still to be recorded ({@link publishedInLane}), or one released
 * without files since the target was removed.
 */
const newerReleased = (version: FilesInLane) => {
  const intended = Option.toArray(intendedFiles(version.target.deployments, historyOf(version)));

  const newer = Array.filter([...intended, ...publishedInLane(version), ...version.target.releasedWithoutFiles], Order.isGreaterThan(VersionOrder)(version.observed.version));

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
 * The plan that publishes a version, or finishes its publication.
 */
const publishing = (version: FilesInLane): FilePlan => {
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
const severalReleases = (version: FilesInLane) => {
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
const planRejected = (version: FilesInLane): FilePlan => {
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
const knowsFiles = ({ commit, observed }: FilesInLane) => {
  return Option.exists(observed.tag.commit, (tagged) => {
    return Option.isSome(observed.deployment) || tagged === commit;
  });
};

/**
 * The plan of a version whose GitHub Release is published with every file: its publication finished, with a notice
 * where nobody knows whether its commit declared more ({@link knowsFiles}). One a person published before npm had the
 * version waits for npm.
 */
const planComplete = (version: FilesInLane): FilePlan => {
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
const planPublished = (version: FilesInLane): FilePlan => {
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
const planDraft = (version: FilesInLane): Option.Option<FilePlan> => {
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
const planSettled = (version: FilesInLane): Option.Option<FilePlan> => {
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
const heldBack = (version: FilesInLane, bumped: readonly string[]) => {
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
 * The release of a target's manifest version from the run's commit, with the files its draft lacks and whether that
 * draft is there.
 */
const releasing = (version: FilesInLane): FilePlan => {
  const { files, releases, tag } = version.observed;

  return {
    ...NO_FILES,
    fileReleases: [
      {
        ...newerReleased(version),
        ...releaseFields(version),
        ...npmFact(version),
        awaited: lackedFrom('person', files),
        commit: version.commit,
        drafted: Option.isSome(tag.commit) && Array.some(releases, Struct.get('draft')),
        files: lackedFrom('workflow', files),
      },
    ],
  };
};

/**
 * What the plan does about a target's manifest version in its lane: {@link planSettled}, else its release from the
 * run's commit ({@link releasing}), unless it is another commit's to finish ({@link unfinishedFiles}), only npm's
 * approval is left ({@link waitsForNpm}) or it is held back ({@link heldBack}).
 */
export const planCurrent = (version: FilesInLane, bumped: readonly string[]): FilePlan => {
  return Option.getOrElse(planSettled(version), () => {
    if (isOfAnotherCommit(version)) {
      return unfinishedFiles(version);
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
 * What the plan does about a version that is not the manifest's of a target the configuration has, and that no
 * Deployment says is released: {@link planSettled}, or what keeps it from being published ({@link unfinishedFiles}). A
 * rejected one of which nothing is left is history, and nothing is said of it.
 */
export const planEarlier = (version: FilesInLane): FilePlan => {
  if (version.observed.rejected && Array.isReadonlyArrayEmpty(version.observed.releases) && !isLeftBehind(version.observed)) {
    return NO_FILES;
  }

  return Option.getOrElse(planSettled(version), () => {
    return unfinishedFiles(version);
  });
};
