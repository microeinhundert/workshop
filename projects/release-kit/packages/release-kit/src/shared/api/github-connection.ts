import { Duration, Effect, flow, Function, Number, Option, pipe, Predicate, type Redacted, Schedule, String } from 'effect';
import { Headers, HttpClient, HttpClientError, HttpClientRequest, type HttpClientResponse } from 'effect/http';

import { HTTP_PAUSES, LONGEST_WAIT, REQUEST_TIMEOUT, TRANSIENT_TRIES } from '#src/shared/api/transient-retry.ts';
import type { RepositoryUnknown } from '#src/shared/model/repository-failures.ts';

/**
 * The REST API's version release-kit is written against.
 */
const API_VERSION = '2022-11-28';

/**
 * The clients every request to GitHub is sent with, each with the API's headers, the workflow token where there is one
 * (absent outside a job, where public repositories still answer reads), a path (`/repos/…`) prefixed with the API's
 * address (`GITHUB_API_URL`, GitHub's own outside GitHub Enterprise Server), and 30 seconds for each try's answer.
 */
export interface GitHubConnection {
  /**
   * Sends a request one time.
   */
  readonly once: HttpClient.HttpClient;
  /**
   * Where release-kit runs: in a GitHub Actions job, with the workflow token, or on a maintainer's machine, with theirs.
   */
  readonly place: RunPlace;
  /**
   * The repository release-kit releases from, as `owner/name`, read once.
   */
  readonly repository: Effect.Effect<string, RepositoryUnknown>;
  /**
   * Tries a request again while GitHub cannot answer now.
   */
  readonly retrying: HttpClient.HttpClient;
}

/**
 * A request with the API's address before its path; an absolute address (a release's `upload_url`) stays as it is.
 */
const addressedTo = (apiUrl: string) => {
  return (request: HttpClientRequest.HttpClientRequest) => {
    if (!pipe(request.url, String.startsWith('/'))) {
      return request;
    }

    return HttpClientRequest.prependUrl(request, apiUrl);
  };
};

/**
 * A request with the token as its bearer, where there is one; the token is read once, at the first request.
 */
const signedWith = (token: Effect.Effect<Option.Option<Redacted.Redacted>>) => {
  return (request: HttpClientRequest.HttpClientRequest) => {
    return Effect.map(token, (found) => {
      return Option.match(found, {
        onNone: Function.constant(request),
        onSome: (given) => {
          return HttpClientRequest.bearerToken(request, given);
        },
      });
    });
  };
};

/**
 * Where release-kit runs: a GitHub Actions job (`GITHUB_ACTIONS=true`) or a maintainer's machine.
 */
export type RunPlace = 'job' | 'machine';

/**
 * What the connection is built from: the HTTP client, the API's address, the token (read once, at the first request),
 * the repository and where release-kit runs.
 */
export interface ConnectionSettings {
  readonly apiUrl: string;
  readonly httpClient: HttpClient.HttpClient;
  readonly place: RunPlace;
  readonly repository: Effect.Effect<string, RepositoryUnknown>;
  readonly token: Effect.Effect<Option.Option<Redacted.Redacted>>;
}

/**
 * What a try of a retried request ended with, which the retry schedule reads: GitHub's answer, or the failure of a
 * request that got none (or whose answer {@link withSpentRateLimitFailed} turned into one).
 */
type TryOutcome = HttpClientError.HttpClientError | HttpClientResponse.HttpClientResponse;

/**
 * The headers GitHub answered a try with, none where it did not answer.
 */
const headersOf = (outcome: TryOutcome) => {
  if (HttpClientError.isHttpClientError(outcome)) {
    return Option.map(Option.fromNullishOr(outcome.response), (response) => {
      return response.headers;
    });
  }

  return Option.some(outcome.headers);
};

/**
 * Whether GitHub refused a request because the token's rate limit is spent: 403 with `x-ratelimit-remaining: 0`.
 */
const isSpentRateLimit = (response: HttpClientResponse.HttpClientResponse) => {
  return response.status === 403 && Option.contains(Headers.get(response.headers, 'x-ratelimit-remaining'), '0');
};

/**
 * A request that failed for a spent rate limit, as {@link withSpentRateLimitFailed} fails it.
 */
type RateLimitFailure = HttpClientError.HttpClientError & {
  readonly reason: HttpClientError.StatusCodeError;
};

/**
 * Whether a request failed for a status GitHub answered with.
 */
const isStatusCodeFailure = (error: unknown): error is RateLimitFailure => {
  return HttpClientError.isHttpClientError(error) && Predicate.isTagged(error.reason, 'StatusCodeError');
};

/**
 * Whether a request failed for a spent rate limit.
 */
export const failedForRateLimit = (error: unknown): error is RateLimitFailure => {
  return isStatusCodeFailure(error) && isSpentRateLimit(error.reason.response);
};

/**
 * Fails a response that refuses for a spent rate limit, so that `HttpClient.retryTransient` retries it, as it does
 * a 429.
 */
const withSpentRateLimitFailed = HttpClient.filterOrFail(Predicate.not(isSpentRateLimit), (response) => {
  return new HttpClientError.HttpClientError({
    reason: new HttpClientError.StatusCodeError({
      request: response.request,
      response,
    }),
  });
});

/**
 * How long until a spent rate limit resets (`x-ratelimit-reset`, in seconds since the epoch), none where the answer
 * names no reset or one already past.
 */
const untilReset = (outcome: TryOutcome, now: number) => {
  return pipe(
    headersOf(outcome),
    Option.flatMap(Headers.get('x-ratelimit-reset')),
    Option.flatMap(Number.parse),
    Option.map((reset) => {
      return Duration.millis(reset * 1000 - now);
    }),
    Option.filter(Duration.isGreaterThan(Duration.zero)),
  );
};

/**
 * The pauses between tries of a GitHub request: {@link HTTP_PAUSES}, each at least until a spent rate limit resets,
 * giving up where it resets later than {@link LONGEST_WAIT}.
 */
const GITHUB_PAUSES = HTTP_PAUSES.pipe(
  Schedule.modifyDelay(({ duration, input, now }: Schedule.Metadata<Duration.Duration, TryOutcome>) => {
    return Effect.succeed(
      Option.match(untilReset(input, now), {
        onNone: Function.constant(duration),
        onSome: Duration.max(duration),
      }),
    );
  }),
  Schedule.while(({ input, now }: Schedule.Metadata<Duration.Duration, TryOutcome>) => {
    return Option.match(untilReset(input, now), {
      onNone: Function.constant(true),
      onSome: Duration.isLessThanOrEqualTo(LONGEST_WAIT),
    });
  }),
);

/**
 * The connection to GitHub over an HTTP client, at the API's address and with the token where there is one.
 */
export const gitHubConnection = (settings: ConnectionSettings): GitHubConnection => {
  const once = settings.httpClient.pipe(
    HttpClient.mapRequest(
      flow(
        addressedTo(settings.apiUrl),
        HttpClientRequest.setHeaders({
          accept: 'application/vnd.github+json',
          'user-agent': 'release-kit',
          'x-github-api-version': API_VERSION,
        }),
      ),
    ),
    HttpClient.mapRequestEffect(signedWith(settings.token)),
    HttpClient.timeout(REQUEST_TIMEOUT),
  );

  const retrying = once.pipe(
    withSpentRateLimitFailed,
    HttpClient.retryTransient({
      schedule: GITHUB_PAUSES,
      times: TRANSIENT_TRIES - 1,
      while: failedForRateLimit,
    }),
  );

  return {
    once,
    place: settings.place,
    repository: settings.repository,
    retrying,
  };
};
