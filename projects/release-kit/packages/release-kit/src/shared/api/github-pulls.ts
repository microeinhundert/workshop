import { Array, Effect, Schema } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { listing, readCall, withParams } from '#src/shared/api/github-reads.ts';
import { currentRepositoryOf, exchange, type GitHubCall, onSuccess, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import type { PullRequest, PullRequestDraft, PullRequestText } from '#src/shared/model/github-records.ts';

/**
 * A pull request as the REST API answers it, its branches as objects of their own.
 */
const PullRequestBodySchema = Schema.Struct({
  base: Schema.Struct({
    ref: Schema.NonEmptyString,
  }),
  body: Schema.NullOr(Schema.String),
  head: Schema.Struct({
    ref: Schema.NonEmptyString,
  }),
  number: Schema.Int,
  title: Schema.NonEmptyString,
});

/**
 * The body of `POST /pulls`.
 */
const CreatePullRequestBodySchema = Schema.Struct({
  base: Schema.String,
  body: Schema.String,
  head: Schema.String,
  title: Schema.String,
});

/**
 * The body of `PATCH /pulls/<number>`.
 */
const UpdatePullRequestBodySchema = Schema.Struct({
  body: Schema.String,
  title: Schema.String,
});

/**
 * The body of `PATCH /pulls/<number>` that closes a pull request.
 */
const ClosePullRequestBodySchema = Schema.Struct({
  body: Schema.String,
  state: Schema.Literal('closed'),
});

/**
 * Reads a pull request.
 */
const decodePullRequest = HttpClientResponse.schemaBodyJson(PullRequestBodySchema);

/**
 * Reads a page of pull requests.
 */
const decodePullRequests = HttpClientResponse.schemaBodyJson(Schema.Array(PullRequestBodySchema));

/**
 * Sets the body of `POST /pulls`.
 */
const encodeCreatePullRequest = HttpClientRequest.schemaBodyJson(CreatePullRequestBodySchema);

/**
 * Sets the body of `PATCH /pulls/<number>` that closes a pull request.
 */
const encodeClosePullRequest = HttpClientRequest.schemaBodyJson(ClosePullRequestBodySchema);

/**
 * Sets the body of `PATCH /pulls/<number>`.
 */
const encodeUpdatePullRequest = HttpClientRequest.schemaBodyJson(UpdatePullRequestBodySchema);

/**
 * A pull request of the REST API as release-kit's record.
 */
const pullRequestOf = (body: typeof PullRequestBodySchema.Type): PullRequest => {
  return {
    base: body.base.ref,
    body: body.body ?? '',
    head: body.head.ref,
    number: body.number,
    title: body.title,
  };
};

/**
 * Sends a write of a pull request and reads the pull request GitHub answers with.
 */
const pullRequestWrite = (connection: GitHubConnection, call: GitHubCall) => {
  return exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapBoth(decodePullRequest(response), {
        onFailure: unreadable(call.doing),
        onSuccess: pullRequestOf,
      });
    }),
  );
};

/**
 * The open pull requests from a branch of the repository (`head=<owner>:<branch>`).
 */
export const openPullRequests = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.openPullRequests')(function* (head: string) {
    const repository = yield* currentRepositoryOf(connection);
    const call = readCall(`${repository.url}/pulls`, `listing the open pull requests from ${head}`, 'pull-requests: read');

    const listed = yield* listing(
      connection,
      withParams(call, {
        head: `${repository.owner}:${head}`,
        state: 'open',
      }),
      decodePullRequests,
    );

    return Array.map(listed, pullRequestOf);
  });
};

/**
 * Opens a pull request; the repository must allow GitHub Actions to create pull requests.
 */
export const createPullRequest = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createPullRequest')(function* (draft: PullRequestDraft) {
    const repository = yield* repositoryUrl(connection);
    const request = yield* HttpClientRequest.post(`${repository}/pulls`).pipe(encodeCreatePullRequest(draft), Effect.orDie);

    return yield* pullRequestWrite(connection, {
      doing: `opening the pull request from ${draft.head}`,
      permission: 'pull-requests: write',
      request,
    });
  });
};

/**
 * Updates a pull request's title and body.
 */
export const updatePullRequest = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.updatePullRequest')(function* (number: number, text: PullRequestText) {
    const repository = yield* repositoryUrl(connection);
    const request = yield* HttpClientRequest.patch(`${repository}/pulls/${number}`).pipe(encodeUpdatePullRequest(text), Effect.orDie);

    return yield* pullRequestWrite(connection, {
      doing: `updating pull request ${number}`,
      permission: 'pull-requests: write',
      request,
    });
  });
};

/**
 * Closes a pull request, its body set to the given text. Its caller closes only a pull request it found open, so a rerun
 * never closes one twice.
 */
export const closePullRequest = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.closePullRequest')(function* (number: number, body: string) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.patch(`${repository}/pulls/${number}`).pipe(
      encodeClosePullRequest({
        body,
        state: 'closed',
      }),
      Effect.orDie,
    );

    return yield* pullRequestWrite(connection, {
      doing: `closing pull request ${number}`,
      permission: 'pull-requests: write',
      request,
    });
  });
};
