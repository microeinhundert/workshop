import { Array, ByteSize, HashSet, Number, Option, Result, Schema, String } from 'effect';
import { Url } from 'effect/http';

import { BflError, BflRequestFailed, BflResponseInvalid } from '@/shared/model/errors';

/**
 * The BFL API host that issues polling URLs.
 */
const BFL_API_HOST = 'api.bfl.ai';

/**
 * Domain suffix of BFL subdomains that may also serve polling URLs.
 */
const BFL_HOST_SUFFIX = '.bfl.ai';

/**
 * Largest result image accepted, protecting Worker memory from oversized downloads.
 */
const MAX_RESULT_SIZE = ByteSize.mebibytes(48);

/**
 * Host suffixes BFL delivers results from; downloads elsewhere are refused so the Worker never fetches
 * arbitrary URLs.
 */
const RESULT_HOST_SUFFIXES = ['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'];

/**
 * Image types accepted as generation results.
 */
const RESULT_MIME_TYPES = HashSet.make('image/jpeg', 'image/png', 'image/webp');

/**
 * The headers a result download is checked against before its body is read: the declared content type and,
 * when present, a finite declared length.
 */
export const ResultHeaders = Schema.Struct({
  'content-length': Schema.optional(Schema.FiniteFromString),
  'content-type': Schema.optional(Schema.String),
});

/**
 * The failure for a result whose size cannot be accepted.
 */
export const resultTooLarge = () => {
  return BflError.make({ message: 'Result too large', reason: BflResponseInvalid.make() });
};

/**
 * Whether an HTTP status is a redirect, which BFL calls must never follow because the key header would be
 * forwarded.
 */
export const isRedirectStatus = Number.between({ maximum: 399, minimum: 300 });

/**
 * Whether a URL embeds a username or password, which provider URLs must never carry.
 */
const hasCredentials = (url: URL) => {
  return String.isNonEmpty(url.username) || String.isNonEmpty(url.password);
};

/**
 * Whether a hostname belongs to BFL and may receive the API key.
 */
const isBflHost = (hostname: string) => {
  return hostname === BFL_API_HOST || String.endsWith(BFL_HOST_SUFFIX)(hostname);
};

/**
 * Whether a hostname is one of BFL's known result delivery hosts.
 */
const isResultHost = (hostname: string) => {
  return Array.some(RESULT_HOST_SUFFIXES, (suffix) => {
    return String.endsWith(suffix)(hostname);
  });
};

/**
 * Parses a provider URL, failing with the given message when it is missing or malformed.
 */
const requireUrl = (value: string | undefined, message: string): Result.Result<URL, BflError> => {
  return Option.match(Option.fromUndefinedOr(value), {
    onNone: () => {
      return Result.fail(BflError.make({ message, reason: BflResponseInvalid.make() }));
    },
    onSome: (text) => {
      return Result.mapError(Url.fromString(text), (cause) => {
        return BflError.make({ cause, message, reason: BflResponseInvalid.make() });
      });
    },
  });
};

/**
 * Accepts only HTTPS polling URLs on BFL hosts without embedded credentials, since the API key is sent to
 * them.
 */
export const requirePollingUrl = (value: string) => {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL polling host');

    if (url.protocol !== 'https:' || !isBflHost(url.hostname) || hasCredentials(url)) {
      return yield* Result.fail(BflError.make({ message: 'Invalid BFL polling host', reason: BflResponseInvalid.make() }));
    }

    return url.href;
  });
};

/**
 * The failure for a redirect, which stops the request before credentials could be forwarded.
 */
export const unexpectedRedirect = () => {
  return BflError.make({ message: 'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.', reason: BflResponseInvalid.make() });
};

/**
 * Accepts only HTTPS result URLs on known delivery hosts without embedded credentials.
 */
export const requireResultUrl = (value: string | undefined) => {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL result URL');

    if (url.protocol !== 'https:' || hasCredentials(url)) {
      return yield* Result.fail(BflError.make({ message: 'Invalid BFL result URL', reason: BflResponseInvalid.make() }));
    }

    if (!isResultHost(url.hostname)) {
      return yield* Result.fail(BflError.make({ message: 'Unrecognized BFL download host; result remains at BFL', reason: BflResponseInvalid.make() }));
    }

    return url;
  });
};

/**
 * The MIME type of a content-type header, without parameters such as charset.
 */
const contentMime = (contentType: string | undefined) => {
  return Option.flatMap(Option.fromUndefinedOr(contentType), (value) => {
    return Array.head(String.split(value, ';'));
  });
};

/**
 * The failure for a result download that broke off or was refused; the job itself stays resumable.
 */
export const downloadFailed = (cause?: unknown) => {
  return BflError.make({ cause, message: 'Result download failed; resume this job', reason: BflRequestFailed.make() });
};

/**
 * Fails unless the result has a supported image type, returning that type.
 */
export const requireResultMime = (contentType: string | undefined): Result.Result<string, BflError> => {
  const mime = Option.filter(contentMime(contentType), (value) => {
    return HashSet.has(RESULT_MIME_TYPES, value);
  });

  return Result.fromOption(mime, () => {
    return downloadFailed();
  });
};

/**
 * Fails when a result's streamed size exceeds the allowed maximum.
 */
export const requireResultSize = (size: number): Result.Result<void, BflError> => {
  if (ByteSize.isGreaterThan(ByteSize.bytes(size), MAX_RESULT_SIZE)) {
    return Result.fail(resultTooLarge());
  }

  return Result.void;
};

/**
 * Fails when a result's declared content length exceeds the allowed maximum; an absent header defers the
 * check to the streamed size.
 */
export const requireDeclaredResultSize = (contentLength: number | undefined): Result.Result<void, BflError> => {
  return Option.match(Option.fromUndefinedOr(contentLength), {
    onNone: () => {
      return Result.void;
    },
    onSome: requireResultSize,
  });
};
