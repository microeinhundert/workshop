import { Array, Effect, Function, Schema } from 'effect';

import protectedPathsFile from '#data/protected-paths.json' with { type: 'json' };
import { APPROVAL_LABEL, changedPaths, latestLabeling, ownerApprovalReasons, protectedChanges } from '#src/features/owner-approval/lib/owner-approval-reasons.ts';
import { decodeProtectedPaths } from '#src/features/owner-approval/model/protected-paths.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { ChangedFileSchema, decodePullRequest, decodeRepository, IssueEventSchema } from '#src/shared/model/github-records.ts';

/**
 * The pages of the changed files of a pull request.
 */
const decodeChangedFiles = Schema.decodeUnknownEffect(Schema.Array(ChangedFileSchema));

/**
 * The pages of the events of a pull request.
 */
const decodeIssueEvents = Schema.decodeUnknownEffect(Schema.Array(IssueEventSchema));

/**
 * The reasons the owner approval refuses a pull request, none where it passes, read from GitHub: the changed files, the
 * pull request's labels, the label's latest `labeled` event and the owner of the repository. The files are all of them,
 * since fewer files than the pull request's `changed_files` (GitHub lists at most 3000) fail the read; where no changed
 * path is protected, nothing else is read.
 */
export const ownerApprovalOf = Effect.fn('ownerApprovalOf')(function* (repository: string, pull: number) {
  const gitHub = yield* GitHub;
  const protectedFile = yield* decodeProtectedPaths(protectedPathsFile).pipe(Effect.orDie);

  const pullRequest = yield* gitHub.read(`repos/${repository}/pulls/${pull}`, decodePullRequest);

  const files = yield* gitHub.pages({
    decode: decodeChangedFiles,
    itemsOf: Function.identity,
    path: `repos/${repository}/pulls/${pull}/files`,
    totalOf: Function.constant(pullRequest.changed_files),
  });

  const paths = changedPaths(files);

  if (Array.isReadonlyArrayEmpty(protectedChanges(paths, protectedFile.paths))) {
    return [];
  }

  const events = yield* gitHub.pages({
    decode: decodeIssueEvents,
    itemsOf: Function.identity,
    path: `repos/${repository}/issues/${pull}/events`,
  });

  const owner = yield* gitHub.read(`repos/${repository}`, decodeRepository);

  return ownerApprovalReasons({
    changedPaths: paths,
    labeling: latestLabeling(events, APPROVAL_LABEL),
    labelPresent: Array.some(pullRequest.labels, (label) => {
      return label.name === APPROVAL_LABEL;
    }),
    owner: owner.owner.login,
    protectedGlobs: protectedFile.paths,
  });
});
