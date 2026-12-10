import { Array, Effect, Function, Option, pipe, Tuple } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeDeployments, decodePayload, decodeRef, decodeReleases, decodeRepository, decodeStatuses, decodeTagObject, type DeploymentBody, type RefBodySchema, releaseOf } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { allPages, exchange, type GitHubCall, onSuccess, pathOf, PER_PAGE, refusedBy, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import type { Deployment, DeploymentStatus, TagRef } from '#src/shared/model/github-records.ts';

/**
 * How many Deployments' statuses are read at once.
 */
const STATUS_READS = 4;

/**
 * A read of the repository: a GET with the given address and what release-kit was doing.
 */
export const readCall = (url: string, doing: string, permission: string): GitHubCall => {
  return {
    doing,
    permission,
    request: HttpClientRequest.get(url),
  };
};

/**
 * A call with query parameters set on its request.
 */
export const withParams = (call: GitHubCall, params: { readonly [Name in string]: string }): GitHubCall => {
  return {
    ...call,
    request: HttpClientRequest.setUrlParams(call.request, params),
  };
};

/**
 * The repository's default branch.
 */
export const defaultBranch = Effect.fnUntraced(function* (connection: GitHubConnection) {
  const repository = yield* repositoryUrl(connection);
  const call = readCall(repository, "reading the repository's default branch", 'contents: read');

  const body = yield* exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decodeRepository(response), unreadable(call.doing));
    }),
  );

  return body.default_branch;
});

/**
 * The commit a reference names: the reference's own object for a lightweight tag, the object of its tag object for an
 * annotated one.
 */
const tagCommit = Effect.fnUntraced(function* (connection: GitHubConnection, ref: typeof RefBodySchema.Type, at: { readonly doing: string; readonly repository: string }) {
  if (ref.object.type !== 'tag') {
    return ref.object.sha;
  }

  const { doing, repository } = at;
  const call = readCall(`${repository}/git/tags/${ref.object.sha}`, doing, 'contents: read');

  const tagObject = yield* exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decodeTagObject(response), unreadable(doing));
    }),
  );

  return tagObject.object.sha;
});

/**
 * The tag of a name, none where GitHub answers 404.
 */
export const tagNamed = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.tag')(function* (name: string) {
    const repository = yield* repositoryUrl(connection);
    const call = readCall(`${repository}/git/ref/tags/${pathOf(name)}`, `reading the tag ${name}`, 'contents: read');

    const ref = yield* exchange(connection, call, (response) => {
      return HttpClientResponse.matchStatus(response, {
        '2xx': (found) => {
          return decodeRef(found).pipe(Effect.mapError(unreadable(call.doing)), Effect.asSome);
        },
        404: Function.constant(Effect.succeedNone),
        orElse: refusedBy(call),
      });
    });

    if (Option.isNone(ref)) {
      return Option.none<TagRef>();
    }

    const commit = yield* tagCommit(connection, ref.value, {
      doing: call.doing,
      repository,
    });

    return Option.some<TagRef>({
      commit,
      name,
    });
  });
};

/**
 * Every item of a paged listing at an address, each page read with `decode`; the call's request keeps the parameters it
 * has, the page's are set on it.
 */
export const listing = <Item>(
  connection: GitHubConnection,
  call: GitHubCall,
  decode: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<
    readonly Item[],
    {
      readonly message: string;
    }
  >,
) => {
  return allPages((page) => {
    const paged: GitHubCall = {
      ...call,
      request: call.request.pipe(
        HttpClientRequest.setUrlParams({
          page,
          per_page: PER_PAGE,
        }),
      ),
    };

    return exchange(
      connection,
      paged,
      onSuccess(paged, (response) => {
        return Effect.mapError(decode(response), unreadable(call.doing));
      }),
    );
  });
};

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
 * A Deployment with its statuses, newest first.
 */
const withStatuses = Effect.fnUntraced(function* (connection: GitHubConnection, repository: string, [deployment, payload]: readonly [DeploymentBody, Deployment['payload']]) {
  const call = readCall(`${repository}/deployments/${deployment.id}/statuses`, `reading the statuses of Deployment ${deployment.id}`, 'deployments: read');
  const statuses = yield* listing(connection, call, decodeStatuses);

  const read: Deployment = {
    environment: deployment.environment,
    id: deployment.id,
    payload,
    ref: deployment.ref,
    statuses: Array.map(statuses, (status): DeploymentStatus => {
      return {
        description: status.description ?? '',
        state: status.state,
      };
    }),
  };

  return read;
});

/**
 * The Deployments release-kit made, those whose payload names a target, a version, a run and a handle, each with its
 * payload.
 */
const releaseKitDeployments = (listed: readonly DeploymentBody[]) => {
  return Array.flatMap(listed, (deployment) => {
    return pipe(
      decodePayload(deployment.payload),
      Option.map((payload) => {
        return Tuple.make(deployment, payload);
      }),
      Option.toArray,
    );
  });
};

/**
 * The Deployments of an environment that release-kit made (those whose payload is release-kit's), each with
 * its statuses.
 */
export const deploymentsOf = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deployments')(function* (environment: string) {
    const repository = yield* repositoryUrl(connection);
    const call = readCall(`${repository}/deployments`, `listing the Deployments of ${environment}`, 'deployments: read');

    const listed = yield* listing(
      connection,
      withParams(call, {
        environment,
      }),
      decodeDeployments,
    );

    return yield* Effect.forEach(
      releaseKitDeployments(listed),
      (pair) => {
        return withStatuses(connection, repository, pair);
      },
      {
        concurrency: STATUS_READS,
      },
    );
  });
};
