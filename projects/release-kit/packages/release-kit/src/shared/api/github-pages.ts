import { Array, Duration, Effect, type FileSystem, Function, Option, Stream } from 'effect';
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodePages, decodeRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { readCall } from '#src/shared/api/github-reads.ts';
import { exchange, type GitHubCall, onSuccess, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { GitHubAnswerBroken, GitHubFileFailed, GitHubNotAsExpected, GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { isUploaded } from '#src/shared/model/github-records.ts';
import type { PagesSource } from '#src/shared/model/github-settings.ts';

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
            reason: GitHubRefused.make({
              status: 404,
            }),
          }),
        ),
      ),
      orElse: refusedBy(call),
    });
  });

  return body.html_url;
});

/**
 * The source of a Pages site by the `build_type` GitHub answers: GitHub Actions for `workflow`, a branch for any other
 * (`legacy`, or none for a site that predates the field).
 */
const sourceOf = (buildType: null | string | undefined): PagesSource => {
  if (buildType !== 'workflow') {
    return 'legacy';
  }

  return 'workflow';
};

/**
 * How GitHub Pages builds the repository's site (`GET /pages`): by GitHub Actions where its `build_type` is
 * `workflow`, from a branch otherwise; none where the repository has no Pages site (404).
 */
export const pagesSourceOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(`${repository}/pages`, 'reading the GitHub Pages site', 'pages: read');

  return yield* exchange(connection, call, (response) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (found) => {
        return Effect.mapBoth(decodePages(found), {
          onFailure: unreadable(call.doing),
          onSuccess: (body) => {
            return Option.some(sourceOf(body.build_type));
          },
        });
      },
      404: Function.constant(Effect.succeed(Option.none<PagesSource>())),
      orElse: refusedBy(call),
    });
  });
});

/**
 * The id of a release's asset of a name, failing where the release has none whole.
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

  const asset = Array.findFirst(releaseOf(found).assets, (candidate) => {
    return candidate.name === name && isUploaded(candidate);
  });

  if (Option.isNone(asset)) {
    return yield* GitHubRequestFailed.make({
      fix: 'Rerun the job, so that its plan sees the release as it is now.',
      message: `GitHub Release ${release} has no asset ${name}, or only one whose upload broke off.`,
      reason: GitHubNotAsExpected.make({}),
    });
  }

  return asset.value.id;
});

/**
 * How long a release asset's download may take once GitHub answered: a site build is larger than any answer of the API.
 */
const DOWNLOAD_TIME = Duration.minutes(10);

/**
 * The most redirects a download follows: GitHub sends an asset's bytes from its storage, one redirect away.
 */
const MOST_REDIRECTS = 5;

/**
 * The connection whose retried requests follow redirects themselves, so that a redirect to another host is sent
 * without the token (`HttpClient.followRedirects` drops `authorization` across origins), where `fetch` would follow it
 * with whatever headers it keeps.
 */
const followingRedirects = (connection: GitHubConnection): GitHubConnection => {
  return {
    ...connection,
    retrying: HttpClient.followRedirects(connection.retrying, MOST_REDIRECTS),
  };
};

/**
 * Streams an answer's bytes into a file, failing where the file cannot be written; a GitHub that breaks off the answer
 * midway cannot answer now, which a rerun clears.
 */
const streamedTo = (fileSystem: FileSystem.FileSystem, call: GitHubCall, file: string) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    const bytes = Stream.mapError(response.stream, (error) => {
      return GitHubAnswerBroken.make({
        message: `GitHub broke off its answer, ${call.doing}: ${error.message}.`,
      });
    });

    return Stream.run(bytes, fileSystem.sink(file)).pipe(
      Effect.catchTag('PlatformError', (error) => {
        return GitHubRequestFailed.make({
          fix: 'Check that the runner can write there, then rerun the job.',
          message: `${file} could not be written, ${call.doing}: ${error.message}.`,
          reason: GitHubFileFailed.make({}),
        });
      }),
    );
  };
};

/**
 * Writes a release's asset of a name to a file (`GET /releases/assets/{id}` with `accept: application/octet-stream`,
 * which GitHub answers with a redirect to its storage), streaming its bytes within {@link DOWNLOAD_TIME}.
 */
export const downloadAsset = (connection: GitHubConnection, fileSystem: FileSystem.FileSystem) => {
  return Effect.fn('GitHub.downloadAsset')(function* (release: number, name: string, file: string) {
    const repository = yield* repositoryUrl(connection);
    const id = yield* assetId(connection, release, name);

    const call: GitHubCall = {
      answerTime: DOWNLOAD_TIME,
      doing: `downloading ${name} from GitHub Release ${release}`,
      permission: 'contents: read',
      request: HttpClientRequest.get(`${repository}/releases/assets/${id}`).pipe(HttpClientRequest.setHeader('accept', 'application/octet-stream')),
    };

    yield* exchange(followingRedirects(connection), call, onSuccess(call, streamedTo(fileSystem, call, file))).pipe(
      Effect.provideService(
        FetchHttpClient.RequestInit,
        FetchHttpClient.RequestInit.of({
          redirect: 'manual',
        }),
      ),
    );
  });
};
