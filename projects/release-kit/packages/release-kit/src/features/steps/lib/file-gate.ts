import { Array, Effect, Function, Option, Predicate } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { declaredFiles, heldBy } from '#src/features/observe/lib/observe-files.ts';
import type { FilePublication, FileRelease } from '#src/features/plan/model/file-work.ts';
import { opensGate } from '#src/features/plan/model/release-gate.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { advance, openOrNewDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { deleteDrafts } from '#src/features/steps/lib/rejection-sweep.ts';
import type { PublishedFiles } from '#src/features/steps/model/file-summary.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';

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
      fix: `Check who changes the GitHub Release on ${tag}, leave one there, and rerun the whole workflow run that tagged it, which builds and attaches what it lacks.`,
      message: `The GitHub Release on ${tag} changed while this run was about to publish it: it is no longer one release with every file.`,
    });
  }

  return found[0];
});

/**
 * The publication of a version of files whose gate is open: its Deployment in the lane made or gone on with, the GitHub
 * Release read once more ({@link completeRelease}), the Deployment `in_progress`, the draft published, then the
 * Deployment `success`; a published release is never written to again. A version older than one released or published
 * in the lane takes neither its place (its Deployment ends `inactive`) nor the latest badge. The Deployment comes
 * first, so that a version is known by it from the first write on: whatever stops the job after it, a later run goes
 * on.
 */
const publishFiles = Effect.fn('publishFiles')(function* (config: ReleaseConfig, publication: FilePublication) {
  const gitHub = yield* GitHub;
  const deployment = yield* openOrNewDeployment(config, publication, publication.tag);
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
 * A release of files that still lacks some in the deploy job, after the release job attached them all: somebody deleted
 * one from the draft. Its Deployment is made `pending`, naming them, so that every later run knows the version, and the
 * job fails, since only a run of the version's own commit builds them again.
 */
const refuseIncomplete = Effect.fn('refuseIncomplete')(function* (config: ReleaseConfig, release: FileRelease) {
  // The plan only releases the configuration's `files` targets.
  const target = yield* Effect.fromOption(filesTargetOf(config, release.workspace)).pipe(Effect.orDie);
  const lacked = Array.join(release.files, ', ');

  const deployment = yield* openOrNewDeployment(
    config,
    {
      ...release,
      files: declaredFiles(target, release.version),
    },
    release.tag,
  );

  yield* advance(deployment, 'pending', `Waiting for ${lacked}.`);

  return yield* ReleaseConflict.make({
    fix: 'Rerun the whole workflow run, which builds and attaches them again; check who deletes files from the draft.',
    message: `The GitHub Release on ${release.tag} lacks ${lacked}, though the release job attached every file, so ${release.workspace} ${release.version} is not published.`,
  });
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
 * The deploy job's steps for the versions of files in its scope: the drafts of the rejected ones deleted, those whose
 * gate is open published, oldest first ({@link publishFiles}), then those that still lack a file refused
 * ({@link refuseIncomplete}). No version waits for another: each is tried though one before it failed, and it never
 * fails itself. Answers with the rejected versions whose drafts it deleted, the versions it published and every
 * failure, for the job to report before it ends with one ({@link failWithFirst}).
 */
export const settleFiles = Effect.fn('settleFiles')(function* (config: ReleaseConfig, scoped: Pick<ReleasePlan, 'filePublications' | 'fileReleases' | 'rejectedFiles'>) {
  const [swept, undeleted] = yield* attemptEach(scoped.rejectedFiles, (rejection) => {
    return Effect.as(deleteDrafts(rejection), rejection);
  });

  const [published, unpublished] = yield* attemptEach(scoped.filePublications, (publication) => {
    return publishFiles(config, publication);
  });

  const [, incomplete] = yield* attemptEach(scoped.fileReleases, (release) => {
    return refuseIncomplete(config, release);
  });

  return {
    failures: [...undeleted, ...unpublished, ...incomplete],
    published,
    swept,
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
