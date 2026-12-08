import { type FetchStub, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Function, Match, Number, Option, pipe, Record, Result, String } from 'effect';
import { Url } from 'effect/http';

import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { releaseBody, SCRIPTED_REPOSITORY } from '#tests/helpers/scripted-github.ts';

/**
 * What the scripted repository holds: the default branch, tags by name with their commits, Releases and Deployments.
 */
export interface ScriptedRepository {
  readonly defaultBranch: string;
  readonly deployments: readonly Deployment[];
  readonly releases: readonly GitHubRelease[];
  readonly tags: { readonly [Name in string]: string };
}

/**
 * GitHub's answer to a read of something the repository does not hold.
 */
const notFound = () => {
  return jsonResponse(404, {
    message: 'Not Found',
  });
};

/**
 * A number a request's query names, or the fallback where it names none.
 */
const queryNumber = (url: URL, name: string, fallback: number) => {
  return pipe(Option.fromNullishOr(url.searchParams.get(name)), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(fallback)));
};

/**
 * One page of a listing, by the `page` and `per_page` of the request.
 */
const pageOf = <Item>(url: URL, items: readonly Item[]) => {
  const page = queryNumber(url, 'page', 1);
  const perPage = queryNumber(url, 'per_page', 30);

  return pipe(items, Array.drop((page - 1) * perPage), Array.take(perPage));
};

/**
 * GitHub's answer to a read of a tag's reference.
 */
const tagAnswer = (repository: ScriptedRepository, path: string) => {
  const name = decodeURIComponent(pipe(path, String.replace('/git/ref/tags/', '')));

  return Option.match(Record.get(repository.tags, name), {
    onNone: notFound,
    onSome: (sha) => {
      return jsonResponse(200, {
        object: {
          sha,
          type: 'commit',
        },
        ref: `refs/tags/${name}`,
      });
    },
  });
};

/**
 * GitHub's answer to a listing of an environment's Deployments.
 */
const deploymentsAnswer = (repository: ScriptedRepository, url: URL) => {
  const environment = url.searchParams.get('environment');

  const listed = Array.filter(repository.deployments, (deployment) => {
    return deployment.environment === environment;
  });

  return jsonResponse(
    200,
    Array.map(pageOf(url, listed), (deployment) => {
      return {
        environment: deployment.environment,
        id: deployment.id,
        payload: deployment.payload,
        ref: deployment.ref,
      };
    }),
  );
};

/**
 * GitHub's answer to a read of a Deployment's statuses.
 */
const statusesAnswer = (repository: ScriptedRepository, path: string) => {
  const deployment = Array.findFirst(repository.deployments, (candidate) => {
    return path === `/deployments/${candidate.id}/statuses`;
  });

  return Option.match(deployment, {
    onNone: notFound,
    onSome: (found) => {
      return jsonResponse(200, found.statuses);
    },
  });
};

/**
 * GitHub's answer to a read of the repository, 404 for anything it does not hold.
 */
const answerRead = (repository: ScriptedRepository, url: URL) => {
  const path = pipe(url.pathname, String.replace(`/repos/${SCRIPTED_REPOSITORY}`, ''));

  if (String.isEmpty(path)) {
    return jsonResponse(200, {
      default_branch: repository.defaultBranch,
    });
  }

  if (pipe(path, String.startsWith('/git/ref/tags/'))) {
    return tagAnswer(repository, path);
  }

  return Match.value(path).pipe(
    Match.when('/releases', () => {
      return jsonResponse(200, Array.map(pageOf(url, repository.releases), releaseBody));
    }),
    Match.when('/deployments', () => {
      return deploymentsAnswer(repository, url);
    }),
    Match.orElse(() => {
      return statusesAnswer(repository, path);
    }),
  );
};

/**
 * A `fetch` that answers GitHub's REST reads of the repository, as GitHub would for {@link SCRIPTED_REPOSITORY}.
 */
export const gitHubAnswering = (repository: ScriptedRepository): FetchStub => {
  return scriptedFetch((input) => {
    return Promise.resolve(
      Result.match(Url.fromString(new Request(input).url), {
        onFailure: notFound,
        onSuccess: (url) => {
          return answerRead(repository, url);
        },
      }),
    );
  });
};
