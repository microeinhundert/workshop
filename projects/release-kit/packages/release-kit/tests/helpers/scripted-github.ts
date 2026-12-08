import { type FetchStub, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, Function, Option, Ref } from 'effect';
import { HttpClient } from 'effect/http';

import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { timedClient } from '#tests/helpers/timed-client.ts';

/**
 * The repository the scripted GitHub answers for.
 */
export const SCRIPTED_REPOSITORY = 'acme/widgets';

/**
 * The REST address of {@link SCRIPTED_REPOSITORY}.
 */
export const REPOSITORY_URL = `https://api.github.com/repos/${SCRIPTED_REPOSITORY}`;

/**
 * The REST API's form of a release.
 */
export const releaseBody = (release: GitHubRelease) => {
  return {
    assets: Array.map(release.assets, (asset) => {
      return {
        name: asset.name,
      };
    }),
    body: release.body,
    draft: release.draft,
    id: release.id,
    name: release.name,
    prerelease: release.prerelease,
    tag_name: release.tag,
    upload_url: `https://uploads.github.com/repos/${SCRIPTED_REPOSITORY}/releases/${release.id}/assets{?name,label}`,
  };
};

/**
 * A release on a tag, published, without assets.
 */
export const releaseOn = (tag: string, id: number): GitHubRelease => {
  return {
    assets: [],
    body: '',
    draft: false,
    id,
    name: tag,
    prerelease: false,
    tag,
  };
};

/**
 * A GitHub that refuses every request with a status and message.
 */
export const refusal = (status: number, message: string, headers: { readonly [Name in string]: string } = {}) => {
  return respondWith(() => {
    return jsonResponse(
      status,
      {
        message,
      },
      headers,
    );
  });
};

/**
 * The environment of a job of {@link SCRIPTED_REPOSITORY} with a workflow token.
 */
export const JOB_ENVIRONMENT = {
  GITHUB_REPOSITORY: SCRIPTED_REPOSITORY,
  GITHUB_TOKEN: 'ghs_scripted',
};

/**
 * Runs an effect against the live GitHub service over a scripted `fetch`, in the given environment, with the file
 * system of the case's platform; the clock's time of each request sent (in milliseconds) goes to `sentAt` where given.
 */
export const overScriptedHttp = (fetch: FetchStub, env: { readonly [Name in string]: string } = JOB_ENVIRONMENT, sentAt?: Ref.Ref<readonly number[]>) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
    const times = sentAt ?? (yield* Ref.make<readonly number[]>([]));
    const client = yield* timedClient(fetch, times);

    return yield* effect.pipe(
      Effect.provideServiceEffect(GitHub, Effect.orDie(GitHub.make)),
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromEnv({
          env,
        }),
      ),
    );
  }, Effect.scoped);
};

/**
 * The requests a scripted `fetch` was sent, in order, with their headers and bodies.
 */
export const sentRequests = (fetch: FetchStub) => {
  return Array.map(recordedCalls(fetch), ([input, init]) => {
    return new Request(input, init);
  });
};

/**
 * The request a scripted `fetch` was sent at a position, failing the case where it was sent fewer.
 */
export const sentRequest = (fetch: FetchStub, index: number) => {
  return Option.getOrThrowWith(Array.get(sentRequests(fetch), index), Function.constant(new Error(`No request ${index} was sent.`)));
};

/**
 * Runs an operation of the GitHub service in the context.
 */
export const withGitHub = Effect.fnUntraced(function* <Value, Failure>(operation: (gitHub: (typeof GitHub)['Service']) => Effect.Effect<Value, Failure>) {
  const gitHub = yield* GitHub;

  return yield* operation(gitHub);
});
