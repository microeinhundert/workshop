import { Effect, Option, pipe, String } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { OPENVERSE, OPENVERSE_TIMEOUT } from '#src/features/openverse/api/openverse-answers.ts';
import { openverseDetailRequest } from '#src/features/openverse/api/openverse-requests.ts';
import type { TokenAnswer } from '#src/features/openverse/api/openverse-token.ts';
import { openverseDetail } from '#src/features/openverse/model/openverse-details.ts';
import { OpenverseImageSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { providerFailure, providerRateLimited, providerRefused, providerTimedOut, type ScopedHttpClient, sendToProvider } from '#src/shared/lib/provider-answers.ts';
import { ProviderResponseInvalid, SnapshotNotFoundError, type SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';

/**
 * The prefix of the snapshot id of an Openverse image: the provider's name and a colon.
 */
const ID_PREFIX = 'openverse:';

/**
 * The body of an image's answer, decoded.
 */
const imageBody = HttpIncomingMessage.schemaBodyJson(OpenverseImageSchema);

/**
 * The failure of a photograph Openverse does not hold, or that the finder may not show.
 */
const notFound = (id: SnapshotId, cause?: unknown) => {
  return SnapshotNotFoundError.make({
    cause,
    id,
    message: `Openverse holds no photograph ${id}`,
  });
};

/**
 * How an image's answer is read: a body that is not an image is `invalid-response`, and an image the finder may not show
 * is not found.
 */
const readImage = (id: SnapshotId) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const image = yield* imageBody(response).pipe(
      Effect.mapError((cause) => {
        return providerFailure(OPENVERSE, {
          cause,
          message: 'Openverse answered with a response the finder cannot read',
          reason: ProviderResponseInvalid.make(),
        });
      }),
    );

    return yield* Effect.fromOption(openverseDetail(image)).pipe(
      Effect.mapError(() => {
        return notFound(id);
      }),
    );
  });
};

/**
 * The answer of an image request: a missing image (404) is not found, a refusal to go faster (429) is `rate-limited`,
 * any other status than success `unavailable`.
 */
const readAnswer = (id: SnapshotId) => {
  return HttpClientResponse.matchStatus({
    '2xx': readImage(id),
    404: () => {
      return Effect.fail(notFound(id));
    },
    429: (response) => {
      return providerRateLimited(OPENVERSE, response);
    },
    orElse: (response) => {
      return providerRefused(OPENVERSE, response);
    },
  });
};

/**
 * Asks Openverse for one image's detail by its snapshot id (`openverse:<uuid>`) on `/v1/images/<uuid>/`, as the
 * registered client when its credentials are set, under the deadline of a search.
 */
export const detailWith = (client: ScopedHttpClient, token: Effect.Effect<TokenAnswer, SnapshotProviderError>) => {
  return Effect.fn('OpenverseProvider.detail')(
    function* (id: SnapshotId) {
      const answer = yield* token;

      const bearer = Option.map(answer, (granted) => {
        return granted.access_token;
      });

      return yield* sendToProvider(OPENVERSE, client, {
        readAnswer: readAnswer(id),
        request: openverseDetailRequest(pipe(id, String.slice(ID_PREFIX.length)), bearer),
      });
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: OPENVERSE_TIMEOUT,
      orElse: () => {
        return providerTimedOut(OPENVERSE);
      },
    }),
  );
};
