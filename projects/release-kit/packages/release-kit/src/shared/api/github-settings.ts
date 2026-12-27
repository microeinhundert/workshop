import { Array, Effect, Function, pipe, Schema, String, Struct } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeRepository } from '#src/shared/api/github-bodies.ts';
import { listing, readCall, sendRead, sendWrite } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { type Reviewer, VisibilitySchema } from '#src/shared/model/github-settings.ts';

/**
 * The permission of a token that manages environments and the repository's settings: an admin's.
 */
export const ADMINISTRATION_WRITE = 'administration: write';

/**
 * A page of `GET /actions/secrets` or `GET /actions/organization-secrets`.
 */
const decodeSecrets = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    secrets: Schema.Array(
      Schema.Struct({
        name: Schema.NonEmptyString,
      }),
    ),
  }),
);

/**
 * `GET /immutable-releases` where they are on.
 */
const decodeImmutable = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    enabled: Schema.Boolean,
  }),
);

/**
 * The repository, of which release-kit reads its visibility.
 */
const decodeVisibility = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    visibility: VisibilitySchema,
  }),
);

/**
 * The repository, of which release-kit reads whether a person or an organization owns it.
 */
const decodeOwner = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    owner: Schema.Struct({
      type: Schema.String,
    }),
  }),
);

/**
 * The token's person (`GET /user`).
 */
const decodeUser = HttpClientResponse.schemaBodyJson(
  Schema.Struct({
    id: Schema.Int,
  }),
);

/**
 * The repository's default branch.
 */
export const defaultBranch = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const body = yield* sendRead(connection, readCall(repository, "reading the repository's default branch", 'contents: read'), decodeRepository);

  return body.default_branch;
});

/**
 * Whether the repository's releases are immutable: GitHub answers 404 where they are not.
 */
export const immutableReleasesOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(`${repository}/immutable-releases`, 'reading whether immutable releases are on', 'administration: read');

  return yield* exchange(connection, call, (response) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': (found) => {
        return Effect.mapBoth(decodeImmutable(found), {
          onFailure: unreadable(call.doing),
          onSuccess: (body) => {
            return body.enabled;
          },
        });
      },
      404: Function.constant(Effect.succeed(false)),
      orElse: refusedBy(call),
    });
  });
});

/**
 * Turns on immutable releases.
 */
export const enableImmutableReleases = Effect.fn('GitHub.enableImmutableReleases')(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);

  yield* sendWrite(connection, {
    doing: 'turning on immutable releases',
    permission: ADMINISTRATION_WRITE,
    request: HttpClientRequest.put(`${repository}/immutable-releases`),
  });
});

/**
 * The names of the secrets on a page of a listing of them.
 */
const secretNames = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.map(decodeSecrets(response), (page) => {
    return Array.map(page.secrets, Struct.get('name'));
  });
};

/**
 * The listings of the secrets a repository's jobs can read: its own, and where an organization owns it, the
 * organization's shared with it. GitHub refuses to list the organization's secrets of a person's repository (422).
 */
const secretKindsOf = Effect.fnUntraced(function* (connection: GitHubConnection, repository: string) {
  const body = yield* sendRead(connection, readCall(repository, "reading the repository's owner", 'metadata: read'), decodeOwner);

  if (body.owner.type !== 'Organization') {
    return ['secrets'];
  }

  return ['secrets', 'organization-secrets'];
});

/**
 * The names of the secrets the repository's jobs can read: its own, then its organization's shared with it, once each.
 */
export const secretNamesOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const kinds = yield* secretKindsOf(connection, repository);

  const lists = yield* Effect.forEach(
    kinds,
    (kind) => {
      const call = readCall(`${repository}/actions/${kind}`, `listing the repository's ${pipe(kind, String.replace('-', ' '))}`, 'secrets: read');

      return listing(connection, call, secretNames);
    },
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.flatten(lists));
});

/**
 * Who can see the repository.
 */
export const visibilityOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const body = yield* sendRead(connection, readCall(repository, "reading the repository's visibility", 'metadata: read'), decodeVisibility);

  return body.visibility;
});

/**
 * The person the token belongs to, as a reviewer.
 */
export const viewerOf = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const body = yield* sendRead(connection, readCall('/user', 'reading who the token belongs to', 'user: read'), decodeUser);

  const viewer: Reviewer = {
    id: body.id,
    type: 'User',
  };

  return viewer;
});
