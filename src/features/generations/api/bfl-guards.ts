import { Result } from 'effect';

import { BflError } from '@/shared/model/errors';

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
const MAX_RESULT_BYTES = 48 * 1024 * 1024;

/**
 * Host suffixes BFL delivers results from; downloads elsewhere are refused so the Worker never fetches
 * arbitrary URLs.
 */
const RESULT_HOST_SUFFIXES = ['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'];

/**
 * Image types accepted as generation results.
 */
const RESULT_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * The part of an HTTP response the status guards inspect.
 */
interface StatusResponse {
  status: number;
}

/**
 * Whether an HTTP status is in the 2xx success range.
 */
export const isSuccessfulStatus = (status: number) => {
  return status >= 200 && status < 300;
};

/**
 * Whether an HTTP status is a redirect, which BFL calls must never follow because the key header would be
 * forwarded.
 */
const isRedirectStatus = (status: number) => {
  return status >= 300 && status < 400;
};

/**
 * Whether a URL embeds a username or password, which provider URLs must never carry.
 */
const hasCredentials = (url: URL) => {
  return url.username !== '' || url.password !== '';
};

/**
 * Whether a hostname belongs to BFL and may receive the API key.
 */
const isBflHost = (hostname: string) => {
  return hostname === BFL_API_HOST || hostname.endsWith(BFL_HOST_SUFFIX);
};

/**
 * Whether a hostname is one of BFL's known result delivery hosts.
 */
const isResultHost = (hostname: string) => {
  return RESULT_HOST_SUFFIXES.some((suffix) => {
    return hostname.endsWith(suffix);
  });
};

/**
 * Parses a provider URL, failing with the given message when it is missing or malformed.
 */
const requireUrl = (value: string | undefined, message: string): Result.Result<URL, BflError> => {
  if (typeof value !== 'string') {
    return Result.fail(new BflError(message, { cause: new TypeError('Expected URL') }));
  }

  return Result.try({
    catch: (cause) => {
      return new BflError(message, { cause });
    },
    try: () => {
      return new URL(value);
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
      return yield* Result.fail(new BflError('Invalid BFL polling host'));
    }

    return url.href;
  });
};

/**
 * Fails when BFL answers with a redirect, stopping the request before credentials could be forwarded.
 */
export const requireNoBflRedirect = (response: StatusResponse): Result.Result<void, BflError> => {
  if (isRedirectStatus(response.status)) {
    return Result.fail(new BflError('BFL returned an unexpected redirect. The request was stopped without forwarding credentials.'));
  }

  return Result.void;
};

/**
 * Fails when BFL rejects the key during connection verification.
 */
export const requireAcceptedBflKey = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(new BflError(`BFL did not accept the key (HTTP ${response.status}).`));
  }

  return Result.void;
};

/**
 * Fails when a status poll returns an unsuccessful HTTP status.
 */
export const requireSuccessfulPoll = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(new BflError('Polling failed; resume the same job later'));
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
      return yield* Result.fail(new BflError('Invalid BFL result URL'));
    }

    if (!isResultHost(url.hostname)) {
      return yield* Result.fail(new BflError('Unrecognized BFL download host; result remains at BFL'));
    }

    return url;
  });
};

/**
 * Fails unless the download succeeded with a supported image type, returning that type.
 */
export const requireResultResponse = (response: StatusResponse, mime: string | undefined): Result.Result<string, BflError> => {
  if (!isSuccessfulStatus(response.status) || mime === undefined || !RESULT_MIME_TYPES.has(mime)) {
    return Result.fail(new BflError('Result download failed; resume this job'));
  }

  return Result.succeed(mime);
};

/**
 * Fails when a result's declared or streamed size is unknown or exceeds the allowed maximum.
 */
export const requireResultSize = (size: number): Result.Result<void, BflError> => {
  if (Number.isNaN(size) || size > MAX_RESULT_BYTES) {
    return Result.fail(new BflError('Result too large'));
  }

  return Result.void;
};
