import { Array, Effect, Schema } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { decodeRelease, decodeReleases, encodeCreateRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import { listing, readCall, sendRead, sendWrite } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { repositoryUrl } from '#src/shared/api/github-rest.ts';
import type { ReleaseDraft, ReleasePublication } from '#src/shared/model/github-records.ts';

/**
 * The body of `PATCH /releases/{id}` that publishes a draft.
 */
const PublishReleaseBodySchema = Schema.Struct({
  draft: Schema.Boolean,
  make_latest: Schema.Literals(['false', 'true']),
  prerelease: Schema.Boolean,
});

/**
 * Sets the body of `PATCH /releases/{id}` that publishes a draft.
 */
const encodePublishRelease = HttpClientRequest.schemaBodyJson(PublishReleaseBodySchema);

/**
 * The releases on a tag, drafts included, found by listing every release, since GitHub's lookup by tag sees published
 * releases only.
 */
export const releasesOn = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.releases')(function* (tag: string) {
    const repository = yield* repositoryUrl(connection);
    const call = readCall(`${repository}/releases`, `listing the GitHub Releases to find those on ${tag}`, 'contents: write');
    const listed = yield* listing(connection, call, decodeReleases);

    const onTag = Array.filter(listed, (release) => {
      return release.tag_name === tag;
    });

    return Array.map(onTag, releaseOf);
  });
};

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

    const created = yield* sendRead(
      connection,
      {
        doing: `creating the GitHub Release of ${draft.tag}`,
        permission: 'contents: write',
        request,
      },
      decodeRelease,
    );

    return releaseOf(created);
  });
};

/**
 * Publishes a draft release, `make_latest` always explicit.
 */
export const publishRelease = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.publishRelease')(function* (release: number, publication: ReleasePublication) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.patch(`${repository}/releases/${release}`).pipe(
      encodePublishRelease({
        draft: false,
        make_latest: publication.makeLatest ? 'true' : 'false',
        prerelease: publication.prerelease,
      }),
      Effect.orDie,
    );

    const published = yield* sendRead(
      connection,
      {
        doing: `publishing GitHub Release ${release}`,
        permission: 'contents: write',
        request,
      },
      decodeRelease,
    );

    return releaseOf(published);
  });
};

/**
 * Deletes a release; its tag stays.
 */
export const deleteRelease = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deleteRelease')(function* (release: number) {
    const repository = yield* repositoryUrl(connection);

    yield* sendWrite(connection, {
      doing: `deleting GitHub Release ${release}`,
      permission: 'contents: write',
      request: HttpClientRequest.delete(`${repository}/releases/${release}`),
    });
  });
};
