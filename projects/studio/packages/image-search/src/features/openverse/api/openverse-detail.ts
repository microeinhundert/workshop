import { Effect, Option, pipe, String } from 'effect';
import { type HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { openverseDetailRequest } from '#src/features/openverse/api/openverse-requests.ts';
import type { TokenAnswer } from '#src/features/openverse/api/openverse-token.ts';
import { openverseDetail } from '#src/features/openverse/model/openverse-details.ts';
import { OpenverseImageSchema } from '#src/features/openverse/model/openverse-responses.ts';
import { answerTo, decodedBody, type ScopedHttpClient, withinProviderDeadline } from '#src/shared/lib/provider-answers.ts';
import { OPENVERSE } from '#src/shared/model/provider-voice.ts';
import { SnapshotNotFoundError, type SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';

/**
 * The prefix of the snapshot id of an Openverse image: the provider's name and a colon.
 */
const ID_PREFIX = 'openverse:';

/**
 * The body of an image's answer, decoded: a body that is not an image is `invalid-response`.
 */
const imageBody = decodedBody(OPENVERSE, HttpIncomingMessage.schemaBodyJson(OpenverseImageSchema));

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
 * How an image's answer is read: an image the finder may not show is not found.
 */
const readImage = (id: SnapshotId) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const image = yield* imageBody(response);

    return yield* Effect.fromOption(openverseDetail(image), () => {
      return notFound(id);
    });
  });
};

/**
 * Asks Openverse for one image's detail by its snapshot id (`openverse:<uuid>`) on `/v1/images/<uuid>/`, as the
 * registered client when its credentials are set, under the deadline of a search: a missing image (404) is not found.
 */
export const detailWith = (client: ScopedHttpClient, token: Effect.Effect<TokenAnswer, SnapshotProviderError>) => {
  return Effect.fn('OpenverseProvider.detail')(
    function* (id: SnapshotId) {
      const answer = yield* token;

      const bearer = Option.map(answer, (granted) => {
        return granted.access_token;
      });

      return yield* answerTo(OPENVERSE, client, openverseDetailRequest(pipe(id, String.slice(ID_PREFIX.length)), bearer), readImage(id), {
        404: () => {
          return Effect.fail(notFound(id));
        },
      });
    },
    withinProviderDeadline(OPENVERSE),
  );
};
