import { Duration, Effect } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { transportText } from '#src/shared/api/transport-text.ts';
import { decodeDeployedReleases, RELEASES_FILE } from '#src/shared/model/covered-release.ts';
import { DeploymentUnreadable } from '#src/shared/model/released-build-failures.ts';

/**
 * How long the site may take to answer.
 */
const ANSWER_TIME = Duration.seconds(20);

/**
 * The list a successful answer holds, failing where it cannot be read.
 */
const listIn = Effect.fn('listIn')(
  function* (_address: string, response: HttpClientResponse.HttpClientResponse) {
    const text = yield* response.text;

    return yield* decodeDeployedReleases(text);
  },
  (effect, address) => {
    return Effect.catchTag(effect, 'SchemaError', ({ message }) => {
      return DeploymentUnreadable.make({
        message: `${address} holds a list of releases that could not be read (${message}): release the docs again, which writes it.`,
      });
    });
  },
);

/**
 * The list of the releases the site describes, read from its answer: a failure naming the address for an answer
 * without it or one that cannot be read.
 */
const listOf = (address: string, response: HttpClientResponse.HttpClientResponse) => {
  return HttpClientResponse.matchStatus(response, {
    '2xx': (found) => {
      return listIn(address, found);
    },
    404: () => {
      return DeploymentUnreadable.make({
        message: `${address} is not there, so the site online says nothing of the versions it describes: release the docs again (the Release: docs workflow), which writes it.`,
      });
    },
    orElse: () => {
      return DeploymentUnreadable.make({
        message: `${address} answered ${response.status}: run the check again once the site answers.`,
      });
    },
  });
};

/**
 * The releases the sub-sites of the deployment served at `site` (its address, without a slash at its end) describe, as
 * its `releases.json` lists them. Fails with `DeploymentUnreadable` where the site does not answer in time, has no such
 * list or one that cannot be read.
 */
export const deployedReleasesAt = Effect.fn('deployedReleasesAt')(function* (site: string) {
  const httpClient = yield* HttpClient.HttpClient;
  const address = `${site}/${RELEASES_FILE}`;

  /**
   * The request sent and its answer read.
   */
  const asked = Effect.gen(function* () {
    const response = yield* httpClient.execute(HttpClientRequest.get(address));

    return yield* listOf(address, response);
  });

  return yield* asked.pipe(
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.timeoutOrElse({
      duration: ANSWER_TIME,
      orElse: () => {
        return DeploymentUnreadable.make({
          message: `${address} did not answer within ${Duration.toSeconds(ANSWER_TIME)} seconds: run the check again once the site answers.`,
        });
      },
    }),
    Effect.catchTag('HttpClientError', ({ reason }) => {
      return DeploymentUnreadable.make({
        message: `${address} could not be reached (${transportText(reason)}): run the check again once the site answers.`,
      });
    }),
  );
});
