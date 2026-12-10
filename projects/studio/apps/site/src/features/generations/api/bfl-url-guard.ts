import { Option, pipe, Result, String } from 'effect';
import { Url } from 'effect/http';

import { BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { hasCredentials, hasHostSuffix } from '#src/shared/api/url-checks.ts';
import { BflError, BflResponseInvalid } from '#src/shared/model/bfl-failures.ts';

/**
 * The BFL API host that issues polling URLs.
 */
const BFL_API_HOST = 'api.bfl.ai';

/**
 * Domain suffix of BFL subdomains that may also serve polling URLs.
 */
const BFL_HOST_SUFFIX = '.bfl.ai';

/**
 * Host suffixes BFL delivers results from: BFL's own domains and the storage services (`.blob.core.windows.net`,
 * `.amazonaws.com`, any account or bucket) its delivery URLs point at. Results elsewhere stay at BFL. The list guards
 * which result URLs the Worker downloads; it sends no API key to these hosts, which only `isBflHost` admits.
 */
const RESULT_HOST_SUFFIXES = ['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'];

/**
 * Whether a hostname belongs to BFL and may receive the API key.
 */
const isBflHost = (hostname: string) => {
  return hostname === BFL_API_HOST || pipe(hostname, String.endsWith(BFL_HOST_SUFFIX));
};

/**
 * Whether a hostname is one of BFL's known result delivery hosts.
 */
const isResultHost = (hostname: string) => {
  return hasHostSuffix(hostname, RESULT_HOST_SUFFIXES);
};

/**
 * Parses a provider URL, failing with the given message when it is missing or malformed.
 */
const requireUrl = (value: string | undefined, message: string): Result.Result<URL, BflError> => {
  return Option.match(Option.fromUndefinedOr(value), {
    onNone: () => {
      return Result.fail(
        BflError.make({
          message,
          reason: BflResponseInvalid.make(),
        }),
      );
    },
    onSome: (text) => {
      return Result.mapError(Url.fromString(text), (cause) => {
        return BflError.make({
          cause,
          message,
          reason: BflResponseInvalid.make(),
        });
      });
    },
  });
};

/**
 * Accepts only HTTPS polling URLs on BFL hosts without embedded credentials, since the API key is sent to
 * them, and returns the accepted URL as a BFL polling URL.
 */
export const requirePollingUrl = (value: string) => {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL polling host');

    if (url.protocol !== 'https:' || !isBflHost(url.hostname) || hasCredentials(url)) {
      return yield* Result.fail(
        BflError.make({
          message: 'Invalid BFL polling host',
          reason: BflResponseInvalid.make(),
        }),
      );
    }

    return BflPollingUrlSchema.make(url.href);
  });
};

/**
 * The failure for a redirect, which stops the request before credentials could be forwarded.
 */
export const unexpectedRedirect = () => {
  return BflError.make({
    message: 'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.',
    reason: BflResponseInvalid.make(),
  });
};

/**
 * Accepts only HTTPS result URLs on known delivery hosts without embedded credentials.
 */
export const requireResultUrl = (value: string | undefined) => {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL result URL');

    if (url.protocol !== 'https:' || hasCredentials(url)) {
      return yield* Result.fail(
        BflError.make({
          message: 'Invalid BFL result URL',
          reason: BflResponseInvalid.make(),
        }),
      );
    }

    if (!isResultHost(url.hostname)) {
      return yield* Result.fail(
        BflError.make({
          message: 'Unrecognized BFL download host; result remains at BFL',
          reason: BflResponseInvalid.make(),
        }),
      );
    }

    return url;
  });
};
