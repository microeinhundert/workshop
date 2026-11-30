import { Array, Config, Duration, Effect, Function, Layer, Option, pipe, Schema } from 'effect';
import { HttpClient, HttpIncomingMessage } from 'effect/http';

import { answerTo, type CommonsClient, commonsFailure, readerOf } from '#src/features/commons/api/commons-answers.ts';
import { commonsDetailRequest, commonsSearchRequest } from '#src/features/commons/api/commons-requests.ts';
import { commonsDetail } from '#src/features/commons/model/commons-details.ts';
import { type CommonsDetailResponse, CommonsDetailResponseSchema, CommonsSearchResponseSchema } from '#src/features/commons/model/commons-responses.ts';
import { commonsPage } from '#src/features/commons/model/commons-snapshots.ts';
import { ProviderNotConfigured, ProviderUnavailable, SnapshotNotFoundError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';
import { type ProviderPage, type ProviderSearch, SnapshotProvider } from '#src/shared/model/snapshot-provider.ts';

/**
 * The setting that holds the identifying user agent the Commons requests carry.
 */
const USER_AGENT_SETTING = 'WIKIMEDIA_USER_AGENT';

/**
 * The longest one Commons request may take, from sending it to decoding the answer.
 */
const REQUEST_TIMEOUT = Duration.seconds(10);

/**
 * The identifying user agent from the settings.
 */
const USER_AGENT = Config.schema(Schema.NonEmptyString, USER_AGENT_SETTING).pipe(
  Effect.mapError((cause) => {
    return commonsFailure(ProviderNotConfigured.make(), `Set ${USER_AGENT_SETTING} to the user agent that identifies this Studio to Wikimedia`, cause);
  }),
);

/**
 * The page of a search's answer: a body that is not a search answer, or one that reports an error, is
 * `invalid-response`.
 */
const readPage = readerOf(HttpIncomingMessage.schemaBodyJson(CommonsSearchResponseSchema), (answer) => {
  return Effect.succeed(commonsPage(answer));
});

/**
 * The body of a file's detail answer, decoded.
 */
const detailBody = HttpIncomingMessage.schemaBodyJson(CommonsDetailResponseSchema);

/**
 * The detail of a file's answer, or its absence: the first page the answer holds, when it is a file the finder may show.
 */
const foundDetail = (id: SnapshotId) => {
  return (answer: CommonsDetailResponse) => {
    return pipe(
      Array.head(answer.query?.pages ?? []),
      Option.flatMap(commonsDetail),
      Effect.fromOption,
      Effect.mapError((cause) => {
        return SnapshotNotFoundError.make({
          cause,
          id,
          message: `Wikimedia Commons holds no photograph ${id}`,
        });
      }),
    );
  };
};

/**
 * The failure of a request that outlived its deadline.
 */
const timedOut = () => {
  return Effect.fail(commonsFailure(ProviderUnavailable.make(), 'Wikimedia Commons did not answer in time'));
};

/**
 * Bounds a request by the deadline that covers sending it, reading the body and decoding it; the scope releases the
 * response, read or not, once the request ends.
 */
const withinDeadline = <Value, Failure, Requirements>(request: Effect.Effect<Value, Failure, Requirements>) => {
  return request.pipe(
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: REQUEST_TIMEOUT,
      orElse: timedOut,
    }),
  );
};

/**
 * The page of a search: a geosearch of an area has no continuation, so its results end with its page.
 */
const endedInArea = (search: ProviderSearch, page: ProviderPage): ProviderPage => {
  return Option.match(search.area, {
    onNone: Function.constant(page),
    onSome: () => {
      return {
        ...page,
        continuation: Option.none(),
      };
    },
  });
};

/**
 * Searches Commons for one page of files, under a deadline.
 */
const searchWith = (client: CommonsClient) => {
  return Effect.fn('CommonsProvider.search')(function* (search: ProviderSearch) {
    const userAgent = yield* USER_AGENT;
    const page = yield* withinDeadline(answerTo(client, commonsSearchRequest(search, userAgent), readPage));

    return endedInArea(search, page);
  });
};

/**
 * Asks Commons for one file's detail by its snapshot id, under a deadline; a file it does not hold, or that the finder
 * may not show, fails not found.
 */
const detailWith = (client: CommonsClient) => {
  return Effect.fn('CommonsProvider.detail')(function* (id: SnapshotId) {
    const userAgent = yield* USER_AGENT;

    return yield* withinDeadline(answerTo(client, commonsDetailRequest(id, userAgent), readerOf(detailBody, foundDetail(id))));
  });
};

/**
 * Builds the Wikimedia Commons provider: a file search in the file namespace, answered in one batch with each file's
 * information, and the detail of one file by its page id, on the HTTP client it is given. Each request reads the identifying user agent from
 * `WIKIMEDIA_USER_AGENT`, and fails with a `ProviderNotConfigured` reason that names the setting while it is missing.
 * The deadline covers the whole request, and each request's responses are released when it ends.
 */
const make = HttpClient.HttpClient.useSync((httpClient) => {
  return SnapshotProvider.of({
    detail: detailWith(HttpClient.withScope(httpClient)),
    name: 'commons',
    search: searchWith(HttpClient.withScope(httpClient)),
  });
});

/**
 * The Wikimedia Commons provider ({@link make}), and the layer that provides it as the {@link SnapshotProvider}, which
 * still needs an `HttpClient` (hence `layerNoDeps`).
 */
export const CommonsProvider = {
  layerNoDeps: Layer.effect(SnapshotProvider, make),
  make,
};
