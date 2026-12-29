import { Effect, Function, Option } from 'effect';
import { HttpClientResponse } from 'effect/http';

import { decodePages } from '#src/shared/api/github-bodies.ts';
import { readCall } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { PagesSource } from '#src/shared/model/github-settings.ts';

/**
 * The address the repository's GitHub Pages site is served at (`GET /pages`),
 * failing with the fix that turns Pages on where the repository has none (404).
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
 * The source of a Pages site by the `build_type` GitHub answers: GitHub Actions for
 * `workflow`, a branch for any other (`legacy`, or none for a site that predates the field).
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
