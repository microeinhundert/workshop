import { Array, Effect, Function, Option, Predicate, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { declaredFiles, heldBy } from '#src/features/observe/lib/observe-files.ts';
import { opensGate } from '#src/features/plan/model/files-gate.ts';
import type { FilePublication, FileRejection, FileRelease, WaitingFiles } from '#src/features/plan/model/files-plan.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { sweepFiles } from '#src/features/steps/lib/files-rejection.ts';
import { openedRelease, type OpenedRelease, recordWaiting } from '#src/features/steps/lib/files-waiting.ts';
import { advance, openOrNewDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import type { PublishedFiles } from '#src/features/steps/model/files-summary.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, GitHubRelease, RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * The GitHub Release a publication is of, read right before it is published: the only one on the tag, carrying every
 * file whole. Anything else means that somebody changed it since the job planned, and fails. What npm says of the
 * version is not asked again: once published there it stays so, and no rejection of it is recorded any more.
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
      fix: `Check who changes the GitHub Release on ${tag}, leave one there, and rerun the whole workflow run that tagged it, which builds and attaches what it lacks; a file a person builds is attached again with \`release-kit attach\`. ${RERUN_LIMIT}`,
      message: `The GitHub Release on ${tag} changed while this run was about to publish it: it is no longer one release with every file.`,
    });
  }

  return found[0];
});

/**
 * Publishes the draft of a complete version, with the latest badge where the Project claims it and the version is
 * neither a prerelease nor older than one of its lane. A published release is never written to again.
 */
const publishDraft = Effect.fn('publishDraft')(function* (config: ReleaseConfig, publication: FilePublication, release: GitHubRelease) {
  if (!release.draft) {
    return;
  }

  const gitHub = yield* GitHub;

  yield* gitHub.publishRelease(release.id, {
    makeLatest: Predicate.isUndefined(publication.newer) && claimsLatest(config, publication),
    prerelease: publication.prerelease,
  });
});

/**
 * The gate of a version whose files are released with a Pages site: its GitHub Release published by the release job,
 * once it carries every file ({@link completeRelease}), since the site is deployed from the published release in the
 * same run. The deploy job then records the files' Deployment.
 */
export const publishWithSite = Effect.fn('publishWithSite')(function* (config: ReleaseConfig, publication: FilePublication) {
  const release = yield* completeRelease(publication);

  yield* publishDraft(config, publication, release);
});

/**
 * The publication of a version of files whose gate is open, on its Deployment: the GitHub Release read once more
 * ({@link completeRelease}), the Deployment `in_progress`, the draft published ({@link publishDraft}), then the
 * Deployment `success`. A version older than one released or published in the lane does not take its place: its
 * Deployment ends `inactive`.
 */
const publishOn = Effect.fn('publishOn')(function* (config: ReleaseConfig, publication: FilePublication, deployment: Deployment) {
  const release = yield* completeRelease(publication);
  const publishing = yield* advance(deployment, 'in_progress', 'Every release file is attached; publishing the GitHub Release.');

  yield* publishDraft(config, publication, release);

  yield* Option.match(Option.fromUndefinedOr(publication.newer), {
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
 * What the deploy job did about versions of files: those it published, the rejected ones it cleared the rest of, and
 * those that wait for a person's files.
 */
interface Settlement {
  readonly published: readonly PublishedFiles[];
  readonly swept: readonly FileRejection[];
  readonly waiting: readonly WaitingFiles[];
}

/**
 * The settlement of nothing a summary tells.
 */
const NOTHING: Settlement = {
  published: [],
  swept: [],
  waiting: [],
};

/**
 * Settles a version by publishing it ({@link publishOn}).
 */
const settledByPublishing = (config: ReleaseConfig, publication: FilePublication, deployment: Deployment) => {
  return Effect.map(publishOn(config, publication, deployment), (published): Settlement => {
    return {
      ...NOTHING,
      published: [published],
    };
  });
};

/**
 * A version of files whose gate is open published ({@link publishOn}), its Deployment in the lane made or gone on with
 * first, so that the version is known by it from the first write on: whatever stops the job after it, a later run goes
 * on.
 */
const publishFiles = Effect.fn('publishFiles')(function* (config: ReleaseConfig, publication: FilePublication) {
  const deployment = yield* openOrNewDeployment(config, publication, publication.tag);

  return yield* settledByPublishing(config, publication, deployment);
});

/**
 * A release of files as its publication: with the release files its Deployment records.
 */
const publicationOf = (release: FileRelease, files: readonly RecordedFile[]): FilePublication => {
  return {
    ...Struct.omit(release, ['awaited', 'commit', 'drafted', 'npmPublished']),
    files,
  };
};

/**
 * A release of files whose rejection was recorded on npm's Deployment after the job planned: cleared as if the plan
 * had known ({@link sweepFiles}).
 */
const settledByRejection = Effect.fn('settledByRejection')(function* (config: ReleaseConfig, release: FileRelease) {
  const rejection: FileRejection = Struct.pick(release, ['lane', 'prerelease', 'tag', 'version', 'workspace']);

  yield* sweepFiles(config, rejection);

  const settlement: Settlement = {
    ...NOTHING,
    swept: [rejection],
  };

  return settlement;
});

/**
 * A release of files recorded as waiting ({@link recordWaiting}). One that waits for npm alone is no news: npm's own
 * Deployment and the lists of what awaits approval say it.
 */
const settledByWaiting = Effect.fn('settledByWaiting')(function* (release: FileRelease, opened: OpenedRelease) {
  const waiting = yield* recordWaiting(release, opened);

  if (Array.isReadonlyArrayEmpty(waiting.files)) {
    return NOTHING;
  }

  const settlement: Settlement = {
    ...NOTHING,
    waiting: [waiting],
  };

  return settlement;
});

/**
 * A release of files whose gate the job found closed: its Deployment in the lane is made or gone on with, so that every
 * later run knows the version and its files, and only then is all the gate asks read again ({@link openedRelease}).
 * Where it is open by now, the job publishes the version ({@link publishOn}); where npm's rejection is recorded, it
 * clears the rest ({@link settledByRejection}); else the version waits ({@link settledByWaiting}).
 */
const settleIncomplete = Effect.fn('settleIncomplete')(function* (config: ReleaseConfig, release: FileRelease) {
  // The plan only releases the configuration's `files` targets.
  const target = yield* Effect.fromOption(filesTargetOf(config, release.workspace)).pipe(Effect.orDie);
  const publication = publicationOf(release, declaredFiles(target, release.version));
  const deployment = yield* openOrNewDeployment(config, publication, release.tag);
  const opened = yield* openedRelease(config, publication, deployment);

  if (opened.rejected) {
    return yield* settledByRejection(config, release);
  }

  if (opensGate(opened)) {
    return yield* settledByPublishing(config, publication, deployment);
  }

  return yield* settledByWaiting(release, opened);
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
 * The deploy job's steps for the versions of files in its scope: what is left of the rejected ones cleared
 * ({@link sweepFiles}), then the others oldest first, those whose gate is open published ({@link publishFiles}) and
 * those whose gate was closed settled ({@link settleIncomplete}). They share one order because the gate of the latter
 * may be open by now: the newest version is published last and ends with the latest badge. No version waits for
 * another: each is tried though one before it failed, and it never fails itself. Answers with the rejected versions it
 * cleared, the versions it published, those that wait for a person's files and every failure, for the job to report
 * before it ends with one ({@link failWithFirst}).
 */
export const settleFiles = Effect.fn('settleFiles')(function* (config: ReleaseConfig, scoped: Pick<ReleasePlan, 'filePublications' | 'fileReleases' | 'rejectedFiles'>) {
  const [cleared, uncleared] = yield* attemptEach(scoped.rejectedFiles, (rejection) => {
    return Effect.as(sweepFiles(config, rejection), rejection);
  });

  const publications = Array.map(scoped.filePublications, (publication) => {
    return {
      settle: publishFiles(config, publication),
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
    failures: Array.appendAll(uncleared, unsettled),
    published: Array.flatMap(settled, Struct.get('published')),
    swept: Array.appendAll(cleared, Array.flatMap(settled, Struct.get('swept'))),
    waiting: Array.flatMap(settled, Struct.get('waiting')),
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
