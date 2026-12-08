import { Array, Effect, Function, Option } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodePages, decodeRelease } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { readCall } from '#src/shared/api/github-reads.ts';
import { exchange, type GitHubCall, onSuccess, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';

/**
 * The address the repository's GitHub Pages site is served at (`GET /pages`), failing with the fix that turns Pages on
 * where the repository has none (404).
 */
export const pagesUrlOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(`${repository}/pages`, 'reading the GitHub Pages site', 'pages: read');

  const body = yield* exchange(connection, call, (response) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (found) => {
        return Effect.mapError(decodePages(found), unreadable(call.doing));
      },
      404: Function.constant(
        Effect.fail(
          GitHubRequestFailed.make({
            fix: 'Turn GitHub Pages on for the repository with GitHub Actions as its source (Settings, Pages, Source), then rerun the job.',
            message: 'The repository has no GitHub Pages site to deploy to.',
          }),
        ),
      ),
      orElse: refusedBy(call),
    });
  });

  return body.html_url;
});

/**
 * The id of a release's asset of a name, failing where the release has none.
 */
const assetId = Effect.fnUntraced(function* (connection: GitHubConnection, release: number, name: string) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(`${repository}/releases/${release}`, `reading GitHub Release ${release} to find ${name}`, 'contents: read');

  const found = yield* exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decodeRelease(response), unreadable(call.doing));
    }),
  );

  const asset = Array.findFirst(found.assets, (candidate) => {
    return candidate.name === name;
  });

  if (Option.isNone(asset)) {
    return yield* GitHubRequestFailed.make({
      fix: 'Rerun the job, so that its plan sees the release as it is now.',
      message: `GitHub Release ${release} has no asset ${name}.`,
    });
  }

  return asset.value.id;
});

/**
 * The bytes of a release's asset of a name (`GET /releases/assets/{id}` with `accept: application/octet-stream`,
 * which GitHub answers with the bytes or a redirect to them).
 */
export const downloadAsset = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.downloadAsset')(function* (release: number, name: string) {
    const repository = yield* repositoryUrl(connection);
    const id = yield* assetId(connection, release, name);

    const call: GitHubCall = {
      doing: `downloading ${name} from GitHub Release ${release}`,
      permission: 'contents: read',
      request: HttpClientRequest.get(`${repository}/releases/assets/${id}`).pipe(HttpClientRequest.setHeader('accept', 'application/octet-stream')),
    };

    const bytes = yield* exchange(
      connection,
      call,
      onSuccess(call, (response) => {
        return Effect.mapError(response.arrayBuffer, unreadable(call.doing));
      }),
    );

    return new Uint8Array(bytes);
  });
};
