import { failing, type FetchStub, type ProcessAnswer, recordedCalls, respondWith, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, DateTime, Effect, Function, Option, Predicate, Ref } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';

import { UploadClient } from '#src/shared/api/github-upload-client.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { GitHubRelease, ReleaseAsset } from '#src/shared/model/github-records.ts';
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
 * The REST API's form of a release asset.
 */
export const assetBody = (asset: ReleaseAsset) => {
  const uploader = Option.map(asset.uploader, (login) => {
    return {
      login,
    };
  });

  return {
    created_at: DateTime.formatIso(asset.createdAt),
    digest: Option.getOrNull(asset.digest),
    id: asset.id,
    name: asset.name,
    size: asset.size,
    state: asset.state,
    uploader: Option.getOrNull(uploader),
  };
};

/**
 * The REST API's form of a release.
 */
export const releaseBody = (release: GitHubRelease) => {
  return {
    assets: Array.map(release.assets, assetBody),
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
  GITHUB_ACTIONS: 'true',
  GITHUB_REPOSITORY: SCRIPTED_REPOSITORY,
  GITHUB_TOKEN: 'ghs_scripted',
};

/**
 * What a case scripts for the live GitHub service.
 */
export interface GitHubScript {
  /**
   * The environment the service reads.
   */
  readonly env: { readonly [Name in string]: string };
  /**
   * The scripted `fetch` GitHub answers on.
   */
  readonly fetch: FetchStub;
  /**
   * How the commands of a maintainer's machine (`gh auth token`,
   * `git remote get-url origin`) end; each fails unless the case answers it.
   */
  readonly processes?: (line: string) => ProcessAnswer;
  /**
   * Where the monotonic clock's reading at each request sent goes, where the case records them.
   */
  readonly sentAt?: Ref.Ref<readonly bigint[]>;
  /**
   * Where each command started goes, where the case records them.
   */
  readonly started?: Ref.Ref<readonly StartedProcess[]>;
}

/**
 * Runs an effect against the live GitHub service over a script, with the file system of the case's platform.
 */
export const overScriptedGitHub = (script: GitHubScript) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
    const times = script.sentAt ?? (yield* Ref.make<readonly bigint[]>([]));
    const started = script.started ?? (yield* Ref.make<readonly StartedProcess[]>([]));
    const client = yield* timedClient(script.fetch, times);
    const answer = script.processes ?? Function.constant(failing('command not found'));
    const env = script.env;

    return yield* effect.pipe(
      Effect.provideServiceEffect(GitHub, Effect.orDie(GitHub.make)),
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provideService(UploadClient, client),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, answer)),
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
 * Runs an effect against the live GitHub service over a scripted `fetch`, in the given environment, with the file
 * system of the case's platform; the monotonic clock's reading at each request sent goes to `sentAt` where given.
 */
export const overScriptedHttp = (fetch: FetchStub, env: { readonly [Name in string]: string } = JOB_ENVIRONMENT, sentAt?: Ref.Ref<readonly bigint[]>) => {
  if (Predicate.isUndefined(sentAt)) {
    return overScriptedGitHub({
      env,
      fetch,
    });
  }

  return overScriptedGitHub({
    env,
    fetch,
    sentAt,
  });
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
