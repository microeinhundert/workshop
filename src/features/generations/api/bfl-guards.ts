import { Result } from 'effect';

import { BflError } from '@/shared/model/errors';

const BFL_API_HOST = 'api.bfl.ai';

const BFL_HOST_SUFFIX = '.bfl.ai';

const MAX_RESULT_BYTES = 48 * 1024 * 1024;

const RESULT_HOST_SUFFIXES = ['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'];

const RESULT_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface StatusResponse {
  status: number;
}

/** Whether an HTTP status is in the 2xx success range. */
export const isSuccessfulStatus = (status: number) => {
  return status >= 200 && status < 300;
};

const isRedirectStatus = (status: number) => {
  return status >= 300 && status < 400;
};

const hasCredentials = (url: URL) => {
  return url.username !== '' || url.password !== '';
};

const isBflHost = (hostname: string) => {
  return hostname === BFL_API_HOST || hostname.endsWith(BFL_HOST_SUFFIX);
};

const isResultHost = (hostname: string) => {
  return RESULT_HOST_SUFFIXES.some((suffix) => {
    return hostname.endsWith(suffix);
  });
};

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

export const requirePollingUrl = (value: string) => {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL polling host');
    if (url.protocol !== 'https:' || !isBflHost(url.hostname) || hasCredentials(url)) {
      return yield* Result.fail(new BflError('Invalid BFL polling host'));
    }
    return url.href;
  });
};

export const requireNoBflRedirect = (response: StatusResponse): Result.Result<void, BflError> => {
  if (isRedirectStatus(response.status)) {
    return Result.fail(new BflError('BFL returned an unexpected redirect. The request was stopped without forwarding credentials.'));
  }
  return Result.void;
};

export const requireAcceptedBflKey = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(new BflError(`BFL did not accept the key (HTTP ${response.status}).`));
  }
  return Result.void;
};

export const requireSuccessfulPoll = (response: StatusResponse): Result.Result<void, BflError> => {
  if (!isSuccessfulStatus(response.status)) {
    return Result.fail(new BflError('Polling failed; resume the same job later'));
  }
  return Result.void;
};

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

export const requireResultResponse = (response: StatusResponse, mime: string | undefined): Result.Result<string, BflError> => {
  if (!isSuccessfulStatus(response.status) || mime === undefined || !RESULT_MIME_TYPES.has(mime)) {
    return Result.fail(new BflError('Result download failed; resume this job'));
  }
  return Result.succeed(mime);
};

export const requireResultSize = (size: number): Result.Result<void, BflError> => {
  if (Number.isNaN(size) || size > MAX_RESULT_BYTES) {
    return Result.fail(new BflError('Result too large'));
  }
  return Result.void;
};
