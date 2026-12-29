import { Array, Effect, Function, Option, Predicate, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { filesDeployments, gateFacts, heldBy, npmSibling } from '#src/features/observe/lib/observe-files.ts';
import { releaseDeployments } from '#src/features/observe/lib/observe-project.ts';
import type { ObservedFile, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import type { FilePublication, FileRelease, WaitingFiles } from '#src/features/plan/model/files-plan.ts';
import { lackedFiles, lackedFrom } from '#src/features/plan/model/lacked-files.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { RERUN_LIMIT } from '#src/features/plan/model/rerun-limit.ts';
import { waitingWords } from '#src/features/plan/model/waiting-text.ts';
import { advance } from '#src/features/steps/lib/lane-deployment.ts';
import { ReleaseConflict } from '#src/features/steps/model/step-failures.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';

/**
 * An unfinished release of files as the deploy job finds it once its Deployment is there: the GitHub Releases read on
 * its tag after it, its files as those hold them, and what npm and the recorded rejections say of the version.
 */
export interface OpenedRelease extends Pick<ObservedFilesVersion, 'npmPublished' | 'rejected'> {
  readonly deployment: Deployment;
  readonly files: readonly ObservedFile[];
  readonly found: readonly GitHubRelease[];
}

/**
 * What the npm target of a release's workspace says of the version now
 * ({@link gateFacts}); of a workspace without one, nothing that holds the files back.
 */
const npmFacts = Effect.fn('npmFacts')(function* (config: ReleaseConfig, release: FilePublication) {
  if (Option.isNone(npmTargetOf(config, release.workspace))) {
    return {
      rejected: false,
    };
  }

  const deployments = yield* releaseDeployments(config);
  const sibling = yield* npmSibling(config, release.workspace, deployments);

  return gateFacts(filesDeployments(deployments, release.workspace), sibling, release);
});

/**
 * Reads all that the gate of a release asks, once its Deployment is there: whoever attaches the last file, approves the
 * version on npm or rejects it looks at the Deployments or starts a run after they did, so one of the two always sees
 * the other. The rejections are read last, so a draft one of them deleted is never taken for one that changed.
 */
export const openedRelease = Effect.fn('openedRelease')(function* (config: ReleaseConfig, publication: FilePublication, deployment: Deployment) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(publication.tag);
  const facts = yield* npmFacts(config, publication);

  const opened: OpenedRelease = {
    ...facts,
    deployment,
    files: heldBy(publication.files, found),
    found,
  };

  return opened;
});

/**
 * What a version waits for, in words: the files it lacks, and npm where it has not published the version.
 */
const awaitedWords = ({ files, npmPublished }: OpenedRelease) => {
  const words = Array.match(lackedFiles(files), {
    onEmpty: Array.empty<string>,
    onNonEmpty: (names) => {
      return [waitingWords(names)];
    },
  });

  if (npmPublished !== false) {
    return Array.join(words, '');
  }

  return Array.join([...words, 'npm to publish the version'], ', and for ');
};

/**
 * What only a draft can wait for, by name: the files of a person it lacks, and npm.
 */
const awaitedNames = ({ files, npmPublished }: OpenedRelease) => {
  const names = lackedFrom('person', files);

  if (npmPublished !== false) {
    return Array.join(names, ', ');
  }

  return Array.join([...names, 'npm to publish the version'], ' and ');
};

/**
 * What stops the job at a release of files that waits: a file of the workflow is lacking, which
 * the release job had attached, so somebody deleted it and only a run of the version's own commit
 * builds it again; or the GitHub Release is no longer the one draft the release job left, to which
 * a person could not attach theirs. None where the version only waits for a person or for npm.
 */
const waitingRefusal = ({ tag, version, workspace }: FileRelease, opened: OpenedRelease) => {
  const lacked = lackedFrom('workflow', opened.files);

  if (Array.isReadonlyArrayNonEmpty(lacked)) {
    return Option.some(
      ReleaseConflict.make({
        fix: `Rerun the whole workflow run, which builds and attaches them again; check who deletes files from the draft. ${RERUN_LIMIT}`,
        message: `The GitHub Release on ${tag} lacks ${Array.join(lacked, ', ')}, though the release job attached every file it builds, so ${workspace} ${version} is not published.`,
      }),
    );
  }

  if (Predicate.isTupleOf(opened.found, 1) && opened.found[0].draft) {
    return Option.none();
  }

  return Option.some(
    ReleaseConflict.make({
      fix: `Check who changes the GitHub Release on ${tag}, leave one draft there or none, and rerun the whole workflow run that tagged it, which drafts it where it is gone. ${RERUN_LIMIT}`,
      message: `The GitHub Release on ${tag} changed since the release job drafted it: it is no longer one draft that waits for ${awaitedNames(opened)}.`,
    }),
  );
};

/**
 * Records that a release of files waits: its Deployment `pending`, naming what for
 * ({@link awaitedWords}). Answers with the version and the files a person attaches, none of them where
 * it waits for npm alone, and fails where nobody could bring what it waits for ({@link waitingRefusal}).
 */
export const recordWaiting = Effect.fn('recordWaiting')(function* (release: FileRelease, opened: OpenedRelease) {
  yield* advance(opened.deployment, 'pending', `Waiting for ${awaitedWords(opened)}.`);

  yield* Option.match(waitingRefusal(release, opened), {
    onNone: Function.constant(Effect.void),
    onSome: Effect.fail,
  });

  const waiting: WaitingFiles = {
    ...Struct.pick(release, ['lane', 'prerelease', 'tag', 'version', 'workspace']),
    ...Struct.pick(opened, ['npmPublished']),
    files: lackedFrom('person', opened.files),
  };

  return waiting;
});
