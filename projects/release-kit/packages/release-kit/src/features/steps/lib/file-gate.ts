import { Array, Effect, Function, Option, Predicate, Result, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { declaredFiles, heldBy } from '#src/features/observe/lib/observe-files.ts';
import type { ObservedFile } from '#src/features/observe/model/observed-state.ts';
import type { FilePublication, FileRelease, WaitingFiles } from '#src/features/plan/model/file-work.ts';
import { lackedFiles, lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { opensGate } from '#src/features/plan/model/release-gate.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { waitingWords } from '#src/features/plan/model/waiting-files.ts';
import { advance, openOrNewDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { deleteDrafts } from '#src/features/steps/lib/rejection-sweep.ts';
import type { PublishedFiles } from '#src/features/steps/model/file-summary.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, GitHubRelease, RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * The GitHub Release a publication is of, read right before it is published: the only one on the tag, carrying every
 * file whole. Anything else means that somebody changed it since the job planned, and fails.
 */
const completeRelease = Effect.fn('completeRelease')(function* ({ files, tag }: FilePublication) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(tag);

  const isComplete = opensGate({
    files: heldBy(files, found),
    rejected: false,
  });

  if (!isComplete || !Predicate.isTupleOf(found, 1)) {
    return yield* ReleaseConflict.make({
      fix: `Check who changes the GitHub Release on ${tag}, leave one there, and rerun the whole workflow run that tagged it, which builds and attaches what it lacks; a file a person builds is attached again with \`release-kit attach\`.`,
      message: `The GitHub Release on ${tag} changed while this run was about to publish it: it is no longer one release with every file.`,
    });
  }

  return found[0];
});

/**
 * The publication of a version of files whose gate is open, on its Deployment: the GitHub Release read once more
 * ({@link completeRelease}), the Deployment `in_progress`, the draft published, then the Deployment `success`; a
 * published release is never written to again. A version older than one released or published in the lane takes neither
 * its place (its Deployment ends `inactive`) nor the latest badge.
 */
const publishOn = Effect.fn('publishOn')(function* (config: ReleaseConfig, publication: FilePublication, deployment: Deployment) {
  const gitHub = yield* GitHub;
  const release = yield* completeRelease(publication);
  const publishing = yield* advance(deployment, 'in_progress', 'Every release file is attached; publishing the GitHub Release.');
  const newer = Option.fromUndefinedOr(publication.newer);

  if (release.draft) {
    yield* gitHub.publishRelease(release.id, {
      makeLatest: Option.isNone(newer) && claimsLatest(config, publication),
      prerelease: publication.prerelease,
    });
  }

  yield* Option.match(newer, {
    onNone: () => {
      return advance(publishing, 'success', 'Every release file is attached and the GitHub Release is published.');
    },
    onSome: (version) => {
      return advance(publishing, 'inactive', `Published after ${version}, which stays the intended release of ${publication.lane}.`);
    },
  });

  const published: PublishedFiles = {
    assets: release.assets,
    publication,
  };

  return published;
});

/**
 * A version of files whose gate is open published ({@link publishOn}), its Deployment in the lane made or gone on with
 * first, so that the version is known by it from the first write on: whatever stops the job after it, a later run goes
 * on.
 */
const publishFiles = Effect.fn('publishFiles')(function* (config: ReleaseConfig, publication: FilePublication) {
  const deployment = yield* openOrNewDeployment(config, publication, publication.tag);

  return yield* publishOn(config, publication, deployment);
});

/**
 * A release of files as its publication: with the release files its Deployment records.
 */
const publicationOf = (release: FileRelease, files: readonly RecordedFile[]): FilePublication => {
  return {
    ...Struct.omit(release, ['awaited', 'commit']),
    files,
  };
};

/**
 * What stops the job at a release of files that lacks some: a file of the workflow, which the release job had attached,
 * so somebody deleted it and only a run of the version's own commit builds it again; or a GitHub Release that is no
 * longer the one draft the release job left, to which a person could not attach theirs. None where the version only
 * waits for a person.
 */
const incompleteRefusal = ({ tag, version, workspace }: FileRelease, files: readonly ObservedFile[], found: readonly GitHubRelease[]) => {
  const lacked = lackedFrom('workflow', files);

  if (Array.isReadonlyArrayNonEmpty(lacked)) {
    return Option.some(
      ReleaseConflict.make({
        fix: 'Rerun the whole workflow run, which builds and attaches them again; check who deletes files from the draft.',
        message: `The GitHub Release on ${tag} lacks ${Array.join(lacked, ', ')}, though the release job attached every file it builds, so ${workspace} ${version} is not published.`,
      }),
    );
  }

  if (Predicate.isTupleOf(found, 1) && found[0].draft) {
    return Option.none();
  }

  return Option.some(
    ReleaseConflict.make({
      fix: `Check who changes the GitHub Release on ${tag}, leave one draft there or none, and rerun the whole workflow run that tagged it, which drafts it where it is gone.`,
      message: `The GitHub Release on ${tag} changed since the release job drafted it: it is no longer one draft that waits for ${Array.join(lackedFrom('person', files), ', ')}.`,
    }),
  );
};

/**
 * An incomplete release of files once its Deployment is there: the GitHub Releases read on its tag after it, and its
 * files as those hold them.
 */
interface OpenedRelease {
  readonly deployment: Deployment;
  readonly files: readonly ObservedFile[];
  readonly found: readonly GitHubRelease[];
}

/**
 * Records that a release of files waits for what it lacks: its Deployment `pending`, naming the files. Answers with
 * the version where they are all a person's, and fails otherwise ({@link incompleteRefusal}).
 */
const recordWaiting = Effect.fn('recordWaiting')(function* (release: FileRelease, { deployment, files, found }: OpenedRelease) {
  yield* advance(deployment, 'pending', `Waiting for ${waitingWords(lackedFiles(files))}.`);

  const refusal = incompleteRefusal(release, files, found);

  if (Option.isSome(refusal)) {
    return yield* refusal.value;
  }

  const waiting: WaitingFiles = {
    ...Struct.pick(release, ['lane', 'prerelease', 'tag', 'version', 'workspace']),
    files: lackedFrom('person', files),
  };

  return waiting;
});

/**
 * A release of files the job found incomplete: its Deployment in the lane is made or gone on with, so that every later
 * run knows the version and its files, and only then is the GitHub Release read again. Whoever attaches the last file
 * reads the Deployment after it, so one of the two always sees the other: where every file is there by now, the job
 * publishes it ({@link publishOn}), a success, and else it is recorded as waiting ({@link recordWaiting}).
 */
const settleIncomplete = Effect.fn('settleIncomplete')(function* (config: ReleaseConfig, release: FileRelease) {
  const gitHub = yield* GitHub;
  // The plan only releases the configuration's `files` targets.
  const target = yield* Effect.fromOption(filesTargetOf(config, release.workspace)).pipe(Effect.orDie);
  const publication = publicationOf(release, declaredFiles(target, release.version));
  const deployment = yield* openOrNewDeployment(config, publication, release.tag);
  const found = yield* gitHub.releases(release.tag);
  const files = heldBy(publication.files, found);

  if (Array.isReadonlyArrayEmpty(lackedFiles(files))) {
    return yield* Effect.map(publishOn(config, publication, deployment), Result.succeed);
  }

  const waiting = recordWaiting(release, {
    deployment,
    files,
    found,
  });

  return yield* Effect.map(waiting, Result.fail);
});

/**
 * Tries a step for each of some versions, in order, though one before failed: what succeeded, then what failed.
 */
const attemptEach = <Version, Value, Failure, Requirements>(versions: readonly Version[], step: (version: Version) => Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.partition(versions, step, {
    concurrency: 1,
  });
};

/**
 * The deploy job's steps for the versions of files in its scope: the drafts of the rejected ones deleted, then the
 * others oldest first, those whose gate is open published ({@link publishFiles}) and those that lacked a file settled
 * ({@link settleIncomplete}). They share one order because the last file of the latter may be there by now: the newest
 * version is published last and ends with the latest badge. No version waits for another: each is tried though one
 * before it failed, and it never fails itself. Answers with the rejected versions whose drafts it deleted, the versions
 * it published, those that wait for a person's files and every failure, for the job to report before it ends with one
 * ({@link failWithFirst}).
 */
export const settleFiles = Effect.fn('settleFiles')(function* (config: ReleaseConfig, scoped: Pick<ReleasePlan, 'filePublications' | 'fileReleases' | 'rejectedFiles'>) {
  const [swept, undeleted] = yield* attemptEach(scoped.rejectedFiles, (rejection) => {
    return Effect.as(deleteDrafts(rejection), rejection);
  });

  const publications = Array.map(scoped.filePublications, (publication) => {
    return {
      settle: Effect.map(publishFiles(config, publication), Result.succeed),
      version: publication.version,
    };
  });

  const releases = Array.map(scoped.fileReleases, (release) => {
    return {
      settle: settleIncomplete(config, release),
      version: release.version,
    };
  });

  const oldestFirst = Array.sortWith([...publications, ...releases], Struct.get('version'), VersionOrder);
  const [settled, unsettled] = yield* attemptEach(oldestFirst, Struct.get('settle'));

  return {
    failures: Array.appendAll(undeleted, unsettled),
    published: Array.getSuccesses(settled),
    swept,
    waiting: Array.getFailures(settled),
  };
});

/**
 * What a log names a failure by.
 */
interface Tagged {
  readonly _tag: string;
}

/**
 * Ends a job with the first of the failures it went on after, none where there is none; the kinds of the others are
 * logged, since a job ends with one, and its rerun meets them again.
 */
export const failWithFirst = <Failure extends Tagged>(failures: readonly Failure[]) => {
  return Array.match(failures, {
    onEmpty: Function.constant(Effect.void),
    onNonEmpty: ([first, ...others]) => {
      const logged = Effect.forEach(
        others,
        ({ _tag }) => {
          return Effect.logWarning('files_unsettled').pipe(
            Effect.annotateLogs({
              failure: _tag,
            }),
          );
        },
        {
          concurrency: 1,
          discard: true,
        },
      );

      return Effect.andThen(logged, Effect.fail(first));
    },
  });
};
