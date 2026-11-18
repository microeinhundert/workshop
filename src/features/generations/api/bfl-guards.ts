import { Array, ByteSize, HashSet, Number, Option, Result, Schema, String } from 'effect';

import { BflError, BflKeyRejected, BflRequestFailed, BflResponseInvalid } from '@/shared/model/errors';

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
 * Decodes a declared content length, failing with a schema issue unless it is a finite number.
 */
const decodeContentLength = Schema.decodeUnknownResult(Schema.FiniteFromString);

/**
 * The failure for a result whose size cannot be accepted.
 */
const resultTooLarge = () => {
  return BflError.make({ message: 'Result too large', reason: BflResponseInvalid.make() });
};

/**
 * The part of an HTTP response the status guards inspect.
 */
interface StatusResponse {
  readonly status: number;
}

/**
 * Whether an HTTP status is in the 2xx success range.
 */
export const isSuccessfulStatus = Number.between({ maximum: 299, minimum: 200 });

/**
 * Whether an HTTP status is a redirect, which BFL calls must never follow because the key header would be
 * forwarded.
 */
const isRedirectStatus = Number.between({ maximum: 399, minimum: 300 });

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
      // The platform URL parser's TypeError is kept as the diagnostic cause.
      return Result.try({
        catch: (cause) => {
          return BflError.make({ cause, message, reason: BflResponseInvalid.make() });
        },
        try: () => {
          return new URL(text);
        },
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
 * Fails when BFL answers with a redirect, stopping the request before credentials could be forwarded.
 */
export const requireNoBflRedirect = (response: StatusResponse): Result.Result<void, BflError> => {
  if (isRedirectStatus(response.status)) {
    return Result.fail(BflError.make({ message: 'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.', reason: BflResponseInvalid.make() }));
  }

  return Result.void;
};

/**
 * Fails when BFL rejects the key during connection verification.
 */
export const requireAcceptedBflKey = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(BflError.make({ message: `BFL did not accept the key (HTTP ${response.status}).`, reason: BflKeyRejected.make() }));
  }

  return Result.void;
};

/**
 * Fails when a status poll returns an unsuccessful HTTP status.
 */
export const requireSuccessfulPoll = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(BflError.make({ message: 'Polling failed; resume the same job later', reason: BflRequestFailed.make() }));
  }

  return Result.void;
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
 * Fails unless the download succeeded with a supported image type, returning that type.
 */
export const requireResultResponse = (response: StatusResponse, contentType: string | undefined): Result.Result<string, BflError> => {
  const mime = Option.filter(contentMime(contentType), (value) => {
    return HashSet.has(RESULT_MIME_TYPES, value);
  });

  if (!isSuccessfulStatus(response.status) || Option.isNone(mime)) {
    return Result.fail(BflError.make({ message: 'Result download failed; resume this job', reason: BflRequestFailed.make() }));
  }

  return Result.succeed(mime.value);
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
 * Fails when a result's declared content length is malformed or exceeds the allowed maximum; an absent
 * header defers the check to the streamed size.
 */
export const requireDeclaredResultSize = (contentLength: string | undefined): Result.Result<void, BflError> => {
  return Option.match(Option.fromUndefinedOr(contentLength), {
    onNone: () => {
      return Result.void;
    },
    onSome: (declared) => {
      return decodeContentLength(declared).pipe(Result.mapError(resultTooLarge), Result.flatMap(requireResultSize));
    },
  });
};
