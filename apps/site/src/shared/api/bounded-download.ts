import { Effect, Function, Number, Option, Predicate, Result, Schema } from 'effect';
import { Headers, HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { boundedStream, readBounded } from '#src/shared/api/byte-stream.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * How much one kind of download may hold, and how it fails: `tooLarge` once the declared or streamed size exceeds
 * `maxBytes`, `failed` when the response is unreadable, has no body or breaks off.
 */
export interface DownloadLimit<Failure extends StudioFailure> {
  readonly failed: (cause?: unknown) => Failure;
  readonly maxBytes: number;
  readonly tooLarge: () => Failure;
}

/**
 * The headers a download is checked against before its body is read: the declared content type and, when present,
 * a finite declared length.
 */
const DownloadHeaders = Schema.Struct({
  'content-length': Schema.optional(Schema.FiniteFromString),
  'content-type': Schema.optional(Schema.String),
});

/**
 * Fails with the limit's `tooLarge` failure when a size exceeds its maximum.
 */
export const requireDownloadSize = <Failure extends StudioFailure>(limit: DownloadLimit<Failure>, size: number): Result.Result<void, Failure> => {
  if (size > limit.maxBytes) {
    return Result.fail(limit.tooLarge());
  }

  return Result.void;
};

/**
 * Fails when the declared content length exceeds the limit; an absent header defers the check to the streamed size.
 */
const requireDeclaredSize = <Failure extends StudioFailure>(limit: DownloadLimit<Failure>, contentLength: number | undefined): Result.Result<void, Failure> => {
  return Option.match(Option.fromUndefinedOr(contentLength), {
    onNone: Function.constant(Result.void),
    onSome: (size) => {
      return requireDownloadSize(limit, size);
    },
  });
};

/**
 * Fails with the limit's `failed` failure when the platform response carries no body at all.
 */
const requireBody = <Failure extends StudioFailure>(limit: DownloadLimit<Failure>, response: HttpClientResponse.HttpClientResponse): Result.Result<void, Failure> => {
  const hasNoBody = Option.exists(HttpClientResponse.toWeb(response), (native) => {
    return Predicate.isNull(native.body);
  });

  if (hasNoBody) {
    return Result.fail(limit.failed());
  }

  return Result.void;
};

/**
 * Decodes the headers of a download response.
 */
const downloadHeaders = HttpIncomingMessage.schemaHeaders(DownloadHeaders);

/**
 * Checks a download before its body is read: its headers decode, its declared length fits the limit and it has a
 * body. Returns the declared content type.
 */
export const checkDownload = Effect.fnUntraced(function* <Failure extends StudioFailure>(response: HttpClientResponse.HttpClientResponse, limit: DownloadLimit<Failure>): Effect.fn.Return<string | undefined, Failure> {
  const headers = yield* downloadHeaders(response).pipe(Effect.mapError(limit.failed));

  yield* domain(() => {
    return requireDeclaredSize(limit, headers['content-length']);
  });

  yield* domain(() => {
    return requireBody(limit, response);
  });

  return headers['content-type'];
});

/**
 * The length the response declares for the body it sends, when it declares one the body will have: a response with a
 * content coding, whose length counts the coded bytes, declares none.
 */
export const declaredLength = (response: HttpClientResponse.HttpClientResponse) => {
  if (Headers.has(response.headers, 'content-encoding')) {
    return Option.none<number>();
  }

  return Headers.get(response.headers, 'content-length').pipe(Option.flatMap(Number.parse));
};

/**
 * A checked download's body as a stream that is cut off with the limit's failure as soon as the streamed size exceeds the
 * limit, which cancels the transfer.
 */
export const streamDownload = <Failure extends StudioFailure>(response: HttpClientResponse.HttpClientResponse, limit: DownloadLimit<Failure>) => {
  return boundedStream(
    response.stream,
    (size) => {
      return requireDownloadSize(limit, size);
    },
    limit.failed,
  );
};

/**
 * Reads a checked download's body into memory, cancelling the transfer as soon as the streamed size exceeds the limit.
 */
export const readDownload = <Failure extends StudioFailure>(response: HttpClientResponse.HttpClientResponse, limit: DownloadLimit<Failure>) => {
  return readBounded(
    response.stream,
    (size) => {
      return requireDownloadSize(limit, size);
    },
    limit.failed,
  );
};
