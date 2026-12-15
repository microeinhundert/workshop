import { type Cause, Match, Option, pipe, Result, String } from 'effect';

import { BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { hasHostSuffix } from '#src/shared/api/url-checks.ts';
import { EMBEDDED_CREDENTIALS, NON_HTTPS, NONSTANDARD_PORT, requireUrlWith, type UrlFailures, type UrlPolicy } from '#src/shared/api/url-policy.ts';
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
 * Host suffixes BFL delivers results from: BFL's own domains and Azure Blob Storage (`.blob.core.windows.net`, any
 * account). Results elsewhere stay at BFL. The list guards which result URLs the Worker downloads; it sends no API key
 * to these hosts, which only `isBflHost` admits.
 */
const RESULT_HOST_SUFFIXES = ['.bfl.ai', '.bfl.ml', '.blob.core.windows.net'];

/**
 * The hosts of Amazon S3 buckets BFL delivers results from, in every form S3 serves them: `bucket.s3.amazonaws.com`,
 * `bucket.s3.<region>.amazonaws.com`, `bucket.s3.dualstack.<region>.amazonaws.com` and
 * `bucket.s3-<region>.amazonaws.com`, with any bucket. The region is anchored to the shape of an AWS region
 * (`eu-west-1`, `us-gov-west-1`), so other `.amazonaws.com` hosts, such as EC2 instances, load balancers, `s3-control`
 * and the S3 object lambda endpoints, are not delivery hosts.
 */
const S3_HOST_PATTERN = /^(?:[a-z0-9.-]+\.)?s3(?:[.-](?:dualstack\.)?[a-z]{2}(?:-gov)?-[a-z]+-\d)?\.amazonaws\.com$/u;

/**
 * Whether a hostname is one BFL delivers results from.
 */
const isResultHost = (hostname: string) => {
  return hasHostSuffix(hostname, RESULT_HOST_SUFFIXES) || S3_HOST_PATTERN.test(hostname);
};

/**
 * The rejection of a result URL on a host BFL does not deliver from.
 */
const UNKNOWN_RESULT_HOST = 'unknown_result_host';

/**
 * What a refused polling URL reads as.
 */
const INVALID_POLLING_URL = 'Invalid BFL polling host';

/**
 * What a refused result URL reads as, unless only its host is unknown.
 */
const INVALID_RESULT_URL = 'Invalid BFL result URL';

/**
 * Whether a hostname belongs to BFL and may receive the API key.
 */
const isBflHost = (hostname: string) => {
  return hostname === BFL_API_HOST || pipe(hostname, String.endsWith(BFL_HOST_SUFFIX));
};

/**
 * The polling URLs the API key is sent to: plain HTTPS on a BFL host, on the default port and without embedded
 * credentials.
 */
const POLLING_POLICY: UrlPolicy = {
  advice: '',
  rejections: [
    NON_HTTPS,
    [
      'not_bfl_host',
      (url) => {
        return !isBflHost(url.hostname);
      },
    ],
    EMBEDDED_CREDENTIALS,
    NONSTANDARD_PORT,
  ],
};

/**
 * The result URLs the Worker downloads: plain HTTPS on the default port without embedded credentials, and last, on a
 * host BFL delivers from, so a URL that is wrong in another way reads as invalid.
 */
const RESULT_POLICY: UrlPolicy = {
  advice: '',
  rejections: [
    NON_HTTPS,
    EMBEDDED_CREDENTIALS,
    NONSTANDARD_PORT,
    [
      UNKNOWN_RESULT_HOST,
      (url) => {
        return !isResultHost(url.hostname);
      },
    ],
  ],
};

/**
 * The failure of a provider URL the adapter refuses, with the given message.
 */
const refused = (message: string) => {
  return BflError.make({
    message,
    reason: BflResponseInvalid.make(),
  });
};

/**
 * The failure of a provider URL that does not parse, which keeps the parser's failure for server-side diagnosis.
 */
const malformed = (message: string) => {
  return (cause: Cause.IllegalArgumentError) => {
    return BflError.make({
      cause,
      message,
      reason: BflResponseInvalid.make(),
    });
  };
};

/**
 * How a polling URL fails: malformed or rejected, it reads the same.
 */
const POLLING_FAILURES: UrlFailures<BflError> = {
  invalid: malformed(INVALID_POLLING_URL),
  rejected: () => {
    return refused(INVALID_POLLING_URL);
  },
};

/**
 * How a result URL fails: one on an unknown host says the result stays at BFL, any other reads as invalid.
 */
const RESULT_FAILURES: UrlFailures<BflError> = {
  invalid: malformed(INVALID_RESULT_URL),
  rejected: (_policy, _url, rejection) => {
    return Match.value(rejection).pipe(
      Match.when(UNKNOWN_RESULT_HOST, () => {
        return refused('Unrecognized BFL download host; result remains at BFL');
      }),
      Match.orElse(() => {
        return refused(INVALID_RESULT_URL);
      }),
    );
  },
};

/**
 * Checks a polling URL under the polling policy.
 */
const requirePolledUrl = requireUrlWith(POLLING_FAILURES, POLLING_POLICY);

/**
 * Checks a result URL under the result policy.
 */
const requireDeliveredUrl = requireUrlWith(RESULT_FAILURES, RESULT_POLICY);

/**
 * Accepts only HTTPS polling URLs on BFL hosts, on the default port and without embedded credentials, since the API
 * key is sent to them, and returns the accepted URL as a BFL polling URL.
 */
export const requirePollingUrl = (value: string) => {
  return Result.map(requirePolledUrl(value), (href) => {
    return BflPollingUrlSchema.make(href);
  });
};

/**
 * The failure for a redirect, which stops the request before credentials could be forwarded.
 */
export const unexpectedRedirect = () => {
  return refused('BFL returned an unexpected redirect. The request was stopped without forwarding credentials.');
};

/**
 * Accepts only HTTPS result URLs on known delivery hosts, on the default port and without embedded credentials; a
 * result without a URL is refused as invalid.
 */
export const requireResultUrl = (value: string | undefined) => {
  return Option.match(Option.fromUndefinedOr(value), {
    onNone: () => {
      return Result.fail(refused(INVALID_RESULT_URL));
    },
    onSome: (text) => {
      return requireDeliveredUrl(text);
    },
  });
};
