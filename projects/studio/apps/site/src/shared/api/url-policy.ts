import { Array, type Cause, HashSet, Option, pipe, type Predicate, Result, String, Tuple } from 'effect';
import { Url } from 'effect/http';

import { hasCredentials, hasHostSuffix } from '#src/shared/api/url-checks.ts';

/**
 * Protocols whose host is safe to echo back in a rejection diagnostic.
 */
const DIAGNOSTIC_PROTOCOLS = HashSet.make('https:', 'http:');

/**
 * Host names plain enough to echo back in a rejection diagnostic.
 */
const DIAGNOSTIC_HOST_PATTERN = /^[a-z0-9.:[\]-]{1,253}$/iu;

/**
 * Host suffixes that name machines on a local or private network rather than the public web.
 */
const LOCAL_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan'];

/**
 * Host names written as IPv4 addresses (the URL parser normalizes every IPv4 spelling to dotted decimal) or as
 * bracketed IPv6 addresses.
 */
const IP_LITERAL_HOST_PATTERN = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[.*\])$/u;

/**
 * A rejection reason and the test that triggers it.
 */
export type UrlRejection = readonly [string, Predicate.Predicate<URL>];

/**
 * The rules Studio checks a download URL against, and what the model should do when one rejects it.
 */
export interface UrlPolicy {
  readonly advice: string;
  readonly rejections: readonly UrlRejection[];
}

/**
 * How a download fails: a URL that does not parse, with the parser's failure as its cause, and one the policy rejects
 * with the rejection's reason.
 */
export interface UrlFailures<Failure> {
  readonly invalid: (cause: Cause.IllegalArgumentError) => Failure;
  readonly rejected: (policy: UrlPolicy, url: URL, rejection: string) => Failure;
}

/**
 * A host name without the trailing dot of its fully qualified form, so `localhost.` reads as `localhost`.
 */
const unqualified = (hostname: string) => {
  return pipe(hostname, String.replace(/\.$/u, ''));
};

/**
 * Whether a host is a single-label name or a name that only resolves on a local or private network.
 */
const isNonPublicHost = (hostname: string) => {
  const host = unqualified(hostname);

  return !pipe(host, String.includes('.')) || hasHostSuffix(host, LOCAL_HOST_SUFFIXES);
};

/**
 * Rejects every URL that is not plain HTTPS.
 */
export const NON_HTTPS: UrlRejection = [
  'non_https_url',
  (url) => {
    return url.protocol !== 'https:';
  },
];

/**
 * Rejects every URL that embeds a username or password.
 */
export const EMBEDDED_CREDENTIALS: UrlRejection = ['embedded_credentials', hasCredentials];

/**
 * Rejects every URL that names a port other than the HTTPS default.
 */
export const NONSTANDARD_PORT: UrlRejection = [
  'nonstandard_port',
  (url) => {
    return String.isNonEmpty(url.port);
  },
];

/**
 * Rejects every URL whose host is an IP address or a name that only resolves on a local or private network, so a
 * request never reaches a machine inside Studio's own network or a cloud's metadata address.
 */
export const PRIVATE_ADDRESSES: readonly UrlRejection[] = [
  [
    'ip_address_host',
    (url) => {
      return IP_LITERAL_HOST_PATTERN.test(url.hostname);
    },
  ],
  [
    'non_public_host',
    (url) => {
      return isNonPublicHost(url.hostname);
    },
  ],
];

/**
 * Reason a download URL is rejected under the policy, or none when Studio may fetch it.
 */
const urlRejection = (policy: UrlPolicy, url: URL): Option.Option<string> => {
  const rejection = Array.findFirst(policy.rejections, ([, isRejected]) => {
    return isRejected(url);
  });

  return Option.map(rejection, Tuple.get(0));
};

/**
 * Host of a rejected URL when it is safe to include in the diagnostic.
 */
export const diagnosticHost = (url: URL) => {
  return Option.liftPredicate(url.hostname, (hostname) => {
    return HashSet.has(DIAGNOSTIC_PROTOCOLS, url.protocol) && DIAGNOSTIC_HOST_PATTERN.test(hostname);
  });
};

/**
 * Makes the check of a download URL under a policy: it parses the URL, resolved against a base when one is given,
 * checks that the policy lets Studio fetch it, and fails with the given failures otherwise.
 */
export const requireUrlWith = <Failure>(failures: UrlFailures<Failure>, policy: UrlPolicy) => {
  return (downloadUrl: string, base?: string): Result.Result<string, Failure> => {
    return Result.gen(function* () {
      const url = yield* Result.mapError(Url.fromString(downloadUrl, base), failures.invalid);

      return yield* Option.match(urlRejection(policy, url), {
        onNone: () => {
          return Result.succeed(url.href);
        },
        onSome: (rejection) => {
          return Result.fail(failures.rejected(policy, url, rejection));
        },
      });
    });
  };
};
