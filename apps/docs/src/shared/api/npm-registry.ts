import { Config, Duration, Effect, Function, pipe, String } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { transportText } from '#src/shared/api/transport-text.ts';
import { ReleasedVersion, releasedVersionOf, TaggedManifest } from '#src/shared/model/released-version.ts';

/**
 * The registry the docs ask unless `npm_config_registry` names another, as npm itself does.
 */
const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

/**
 * The address of the registry the docs ask, without a slash at its end.
 */
export const npmRegistry = Config.String('npm_config_registry').pipe(Config.withDefault(DEFAULT_REGISTRY), Config.map(String.replace(/\/+$/u, '')));

/**
 * How long the registry may take to answer before it counts as unreachable.
 */
const ANSWER_TIME = Duration.seconds(20);

/**
 * Reads the manifest of the version a dist-tag names from a registry's answer.
 */
const decodeTaggedManifest = HttpClientResponse.schemaBodyJson(TaggedManifest);

/**
 * A package name as one path segment of the registry, a scoped name's `/` escaped (`@acme%2fwidgets`).
 */
const escapedName = (name: string) => {
  return pipe(name, String.replace('/', '%2f'));
};

/**
 * The registry could not be asked, for the given reason.
 */
const unreachable = (reason: string): ReleasedVersion => {
  return ReleasedVersion.cases.RegistryUnreachable.make({
    reason,
  });
};

/**
 * The released version a registry's answer for a package's `latest` names: none for 404 (no such package, or no
 * `latest`), the registry unreachable for an answer it could not give or one that could not be read.
 */
const answerOf = (response: HttpClientResponse.HttpClientResponse) => {
  return HttpClientResponse.matchStatus(response, {
    '2xx': (found) => {
      return decodeTaggedManifest(found).pipe(
        Effect.map(releasedVersionOf),
        Effect.orElseSucceed(() => {
          return unreachable('the registry answered with a manifest that could not be read');
        }),
      );
    },
    404: Function.constant(Effect.succeed(ReleasedVersion.cases.Unreleased.make({}))),
    orElse: () => {
      return Effect.succeed(unreachable(`the registry answered ${response.status}`));
    },
  });
};

/**
 * What the registry at the given address says the released version of the named package is: the version its `latest`
 * dist-tag names, with the commit it was published from. A registry that cannot be reached, does not answer in time or
 * answers something else is a state of the answer, `RegistryUnreachable`, and never a failure, so its caller can say
 * so.
 */
export const releasedVersion = Effect.fn('releasedVersion')(function* (registry: string, name: string) {
  const httpClient = yield* HttpClient.HttpClient;
  const request = HttpClientRequest.get(`${registry}/${escapedName(name)}/latest`).pipe(HttpClientRequest.acceptJson);

  /**
   * The request sent and its answer read.
   */
  const asked = Effect.gen(function* () {
    const response = yield* httpClient.execute(request);

    return yield* answerOf(response);
  });

  return yield* asked.pipe(
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.timeoutOrElse({
      duration: ANSWER_TIME,
      orElse: () => {
        return Effect.succeed(unreachable(`the registry did not answer within ${Duration.toSeconds(ANSWER_TIME)} seconds`));
      },
    }),
    Effect.catch(({ reason }) => {
      return Effect.succeed(unreachable(`the registry could not be reached (${transportText(reason)})`));
    }),
  );
});
