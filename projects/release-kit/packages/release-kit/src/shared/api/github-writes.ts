import { Effect, Function, Option, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeRelease, encodeCreateRef, encodeCreateRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, onSuccess, refusalMessage, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { GitHubRejected, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { ReleaseDraft, TagRef } from '#src/shared/model/github-records.ts';

/**
 * Creates a release on its tag and commit, `make_latest` always explicit, since GitHub otherwise makes a newly
 * published release the latest.
 */
export const createRelease = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createRelease')(function* (draft: ReleaseDraft) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.post(`${repository}/releases`).pipe(
      encodeCreateRelease({
        body: draft.body,
        draft: draft.draft,
        make_latest: draft.makeLatest ? 'true' : 'false',
        name: draft.name,
        prerelease: draft.prerelease,
        tag_name: draft.tag,
        target_commitish: draft.commit,
      }),
      Effect.orDie,
    );

    const call: GitHubCall = {
      doing: `creating the GitHub Release of ${draft.tag}`,
      permission: 'contents: write',
      request,
    };

    const created = yield* exchange(
      connection,
      call,
      onSuccess(call, (response) => {
        return Effect.mapError(decodeRelease(response), unreadable(call.doing));
      }),
    );

    return releaseOf(created);
  });
};

/**
 * The failure of a tag GitHub refused with 422: `TagAlreadyExists` where the reference exists, a refusal naming the
 * commit otherwise.
 */
const refusedTag = Effect.fnUntraced(function* (tag: TagRef, response: HttpClientResponse.HttpClientResponse) {
  const reason = yield* refusalMessage(response);

  if (Option.exists(reason, String.includes('already exists'))) {
    return yield* TagAlreadyExists.make({
      tag: tag.name,
    });
  }

  return yield* GitHubRequestFailed.make({
    fix: `Check that commit ${tag.commit} is in the repository, then rerun the job.`,
    message: `GitHub refused the tag ${tag.name} on ${tag.commit}: ${Option.getOrElse(reason, Function.constant('422'))}.`,
    reason: GitHubRejected.make({
      status: 422,
    }),
  });
});

/**
 * Creates a lightweight tag (`POST /git/refs`), failing `TagAlreadyExists` where GitHub has the reference.
 */
export const createTag = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createTag')(function* (tag: TagRef) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.post(`${repository}/git/refs`).pipe(
      encodeCreateRef({
        ref: `refs/tags/${tag.name}`,
        sha: tag.commit,
      }),
      Effect.orDie,
    );

    const call: GitHubCall = {
      doing: `creating the tag ${tag.name}`,
      permission: 'contents: write',
      request,
    };

    yield* exchange(connection, call, (response) => {
      return HttpClientResponse.matchStatus(response, {
        '2xx': Function.constant(Effect.void),
        422: (refused) => {
          return refusedTag(tag, refused);
        },
        orElse: refusedBy(call),
      });
    });
  });
};
