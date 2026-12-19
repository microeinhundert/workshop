import { Effect, type FileSystem, Function, Option, pipe, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeAsset, decodeRelease, encodeCreateRef, encodeCreateRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, onSuccess, refusalMessage, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { AssetAlreadyExists, GitHubFileFailed, GitHubRejected, GitHubRequestFailed, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import type { AssetUpload, ReleaseAsset, ReleaseDraft, TagRef } from '#src/shared/model/github-records.ts';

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

/**
 * The address a release takes uploads at: its `upload_url` without the URI template that ends it.
 */
const uploadAddress = Effect.fnUntraced(function* (connection: GitHubConnection, release: number, doing: string) {
  const repository = yield* repositoryUrl(connection);

  const call: GitHubCall = {
    doing,
    permission: 'contents: write',
    request: HttpClientRequest.get(`${repository}/releases/${release}`),
  };

  const found = yield* exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decodeRelease(response), unreadable(doing));
    }),
  );

  return pipe(found.upload_url, String.replace(/\{[^}]*\}$/u, ''));
});

/**
 * The bytes of a file to upload, failing where the build left none to read.
 */
const uploadBytes = (fileSystem: FileSystem.FileSystem, upload: AssetUpload) => {
  return Effect.mapError(fileSystem.readFile(upload.file), (error) => {
    return GitHubRequestFailed.make({
      fix: 'Rerun the job from its build stage, so that the release asset is built again.',
      message: `The file to upload as ${upload.name} could not be read: ${error.message}.`,
      reason: GitHubFileFailed.make({}),
    });
  });
};

/**
 * Reads GitHub's answer to an upload: the asset for a success, `AssetAlreadyExists` for 422 (an asset of that name is
 * there), a refusal otherwise.
 */
const uploadAnswer = (call: GitHubCall, upload: AssetUpload) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (uploaded) => {
        return Effect.mapBoth(decodeAsset(uploaded), {
          onFailure: unreadable(call.doing),
          onSuccess: (asset): ReleaseAsset => {
            return {
              digest: Option.fromNullishOr(asset.digest),
              name: asset.name,
            };
          },
        });
      },
      422: () => {
        return Effect.fail(
          AssetAlreadyExists.make({
            asset: upload.name,
          }),
        );
      },
      orElse: refusedBy(call),
    });
  };
};

/**
 * Uploads a file to a release, failing `AssetAlreadyExists` where GitHub answers 422 (an asset of that name is there).
 */
export const uploadAsset = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('GitHub.uploadAsset')(function* (release: number, upload: AssetUpload) {
    const doing = `uploading ${upload.name} to GitHub Release ${release}`;
    const address = yield* uploadAddress(connection, release, doing);

    const bytes = yield* uploadBytes(fileSystem, upload);

    const call: GitHubCall = {
      doing,
      permission: 'contents: write',
      request: HttpClientRequest.post(address).pipe(
        HttpClientRequest.setUrlParams({
          name: upload.name,
        }),
        HttpClientRequest.bodyUint8Array(bytes, 'application/octet-stream'),
      ),
    };

    return yield* exchange(connection, call, uploadAnswer(call, upload));
  });
};
