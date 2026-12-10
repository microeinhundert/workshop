import { Effect, Function, Option, Predicate, Result, Schema, SchemaTransformation } from 'effect';
import { HttpClientResponse, HttpIncomingMessage } from 'effect/http';

import { boundedStream, readBounded } from '#src/shared/api/byte-stream.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * How much one kind of download may hold, and how it fails.
 */
export interface DownloadLimit<Failure extends StudioFailure> {
  /**
   * How the download fails when the response is unreadable, has no body or breaks off.
   */
  readonly failed: (cause?: unknown) => Failure;
  /**
   * The most bytes the download may hold.
   */
  readonly maxBytes: number;
  /**
   * How the download fails once the declared or streamed size exceeds the maximum.
   */
  readonly tooLarge: () => Failure;
}

/**
 * A declared length: digits only, so an empty, signed, decimal, hexadecimal or exponent form is no length, as a number
 * of bytes.
 */
const DeclaredLengthSchema = Schema.String.check(Schema.isPattern(/^\d+$/u)).pipe(Schema.decodeTo(Schema.Finite.check(Schema.isInt()), SchemaTransformation.numberFromString));

/**
 * The headers a download is checked against before its body is read: the declared content type, the content coding and,
 * when present, a declared length that is a whole number of bytes.
 */
const DownloadHeaders = Schema.Struct({
  'content-encoding': Schema.optional(Schema.String),
  'content-length': Schema.optional(DeclaredLengthSchema),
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
 * What a checked download declares: its content type and the length of the body it will send, none when the response
 * declares no length or has a content coding, whose length counts the coded bytes and not the bytes that stream.
 */
export interface DownloadFacts {
  readonly contentLength: Option.Option<number>;
  readonly contentType: string | undefined;
}

/**
 * Decodes the headers of a download response.
 */
const downloadHeaders = HttpIncomingMessage.schemaHeaders(DownloadHeaders);

/**
 * Checks a download before its body is read: its headers decode, its declared length fits the limit and it has a
 * body. Returns what it declares.
 */
export const checkDownload = Effect.fnUntraced(function* <Failure extends StudioFailure>(response: HttpClientResponse.HttpClientResponse, limit: DownloadLimit<Failure>): Effect.fn.Return<DownloadFacts, Failure> {
  const headers = yield* downloadHeaders(response).pipe(Effect.mapError(limit.failed));

  yield* domain(() => {
    return requireDeclaredSize(limit, headers['content-length']);
  });

  yield* domain(() => {
    return requireBody(limit, response);
  });

  return {
    contentLength: Option.filter(Option.fromUndefinedOr(headers['content-length']), () => {
      return Predicate.isUndefined(headers['content-encoding']);
    }),
    contentType: headers['content-type'],
  };
});

/**
 * A checked download's body as a stream that is cut off with the limit's failure as soon as the streamed size exceeds
 * the limit, which cancels the transfer.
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
