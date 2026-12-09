import { type FetchStub, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Match, Option, pipe, Record, Result, String } from 'effect';
import { Url } from 'effect/http';

import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import type { WorldSettings } from '#tests/helpers/fake-world.ts';
import { isSettingsPath, settingsAnswer } from '#tests/helpers/github-settings-answering.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { releaseBody, SCRIPTED_REPOSITORY } from '#tests/helpers/scripted-github.ts';
import { notFound, pageOf } from '#tests/helpers/scripted-paging.ts';

/**
 * What the scripted repository holds: the default branch, tags by name with their commits, Releases and Deployments.
 */
export interface ScriptedRepository {
  /**
   * The contents of release assets by the asset's id (`<release id> * 100 + <index>`, as {@link releaseBody} numbers
   * them); none where a case downloads no asset.
   */
  readonly assetContents?: { readonly [Id in string]: string };
  readonly defaultBranch: string;
  readonly deployments: readonly Deployment[];
  /**
   * The address GitHub Pages serves the repository at; none for a repository without Pages.
   */
  readonly pagesUrl?: string;
  readonly releases: readonly GitHubRelease[];
  /**
   * The repository's settings, as the fake world holds them; none where a case reads none.
   */
  readonly settings?: WorldSettings;
  readonly tags: { readonly [Name in string]: string };
}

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
 * GitHub's answer to a read of the repository's Pages site.
 */
const pagesAnswer = (repository: ScriptedRepository) => {
  return Option.match(Option.fromUndefinedOr(repository.pagesUrl), {
    onNone: notFound,
    onSome: (url) => {
      return jsonResponse(200, {
        build_type: 'workflow',
        html_url: url,
      });
    },
  });
};

/**
 * GitHub's answer to a read of the repository itself: its default branch, its owner (an organization, so that the
 * secrets' read lists the organization's too) and, where it is scripted, its visibility.
 */
const repositoryAnswer = (repository: ScriptedRepository) => {
  return jsonResponse(200, {
    default_branch: repository.defaultBranch,
    owner: {
      type: 'Organization',
    },
    ...Option.match(Option.fromUndefinedOr(repository.settings), {
      onNone: Record.empty,
      onSome: (settings) => {
        return {
          visibility: settings.visibility,
        };
      },
    }),
  });
};

/**
 * GitHub's answer to a read of one Release, by its id.
 */
const releaseAnswer = (repository: ScriptedRepository, path: string) => {
  const release = Array.findFirst(repository.releases, (candidate) => {
    return path === `/releases/${candidate.id}`;
  });

  return Option.match(release, {
    onNone: notFound,
    onSome: (found) => {
      return jsonResponse(200, releaseBody(found));
    },
  });
};

/**
 * GitHub's answer to a download of a release asset's bytes, by the asset's id.
 */
const assetAnswer = (repository: ScriptedRepository, path: string) => {
  const id = pipe(path, String.replace('/releases/assets/', ''));

  return Option.match(Record.get(repository.assetContents ?? {}, id), {
    onNone: notFound,
    onSome: (contents) => {
      return new Response(contents, {
        headers: {
          'content-type': 'application/octet-stream',
        },
        status: 200,
      });
    },
  });
};

/**
 * GitHub's answer to a read under one Release: an asset's bytes, or the Release.
 */
const oneReleaseAnswer = (repository: ScriptedRepository, path: string) => {
  if (pipe(path, String.startsWith('/releases/assets/'))) {
    return assetAnswer(repository, path);
  }

  return releaseAnswer(repository, path);
};

/**
 * GitHub's answer to a read of the repository, 404 for anything it does not hold.
 */
const answerRead = (repository: ScriptedRepository, url: URL) => {
  const path = pipe(url.pathname, String.replace(`/repos/${SCRIPTED_REPOSITORY}`, ''));

  if (String.isEmpty(path)) {
    return repositoryAnswer(repository);
  }

  if (isSettingsPath(path)) {
    return settingsAnswer(repository.settings, path, url);
  }

  if (pipe(path, String.startsWith('/git/ref/tags/'))) {
    return tagAnswer(repository, path);
  }

  if (pipe(path, String.startsWith('/releases/'))) {
    return oneReleaseAnswer(repository, path);
  }

  return Match.value(path).pipe(
    Match.when('/releases', () => {
      return jsonResponse(200, Array.map(pageOf(url, repository.releases), releaseBody));
    }),
    Match.when('/deployments', () => {
      return deploymentsAnswer(repository, url);
    }),
    Match.when('/pages', () => {
      return pagesAnswer(repository);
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
