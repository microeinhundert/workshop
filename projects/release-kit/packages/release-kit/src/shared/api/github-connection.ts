import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Duration, Effect, flow, Function, Option, pipe, Predicate, type Redacted, Schedule, Schema, String } from 'effect';
import { Headers, HttpClient, type HttpClientError, HttpClientRequest, type HttpClientResponse } from 'effect/http';

import { HTTP_PAUSES, isStatusCodeFailure, LONGEST_WAIT, REQUEST_TIMEOUT, type StatusCodeFailure, TRANSIENT_TRIES, withResponsesFailed } from '#src/shared/api/transient-retry.ts';
import type { RepositoryUnknown } from '#src/shared/model/repository-failures.ts';

/**
 * The REST API's version release-kit is written against.
 */
const API_VERSION = '2022-11-28';

/**
 * The clients every request to GitHub is sent with, each with the API's headers, the workflow token where there is one
 * (absent outside a job, where public repositories still answer reads), a path (`/repos/…`) prefixed with the API's
 * address (`GITHUB_API_URL`, GitHub's own outside GitHub Enterprise Server), and 30 seconds for each try's answer but
 * an upload's.
 */
export interface GitHubConnection {
  /**
   * Sends a request one time.
   */
  readonly once: HttpClient.HttpClient;
  /**
   * Where release-kit runs: in a GitHub Actions job, with the workflow token, or on a maintainer's machine, with
   * theirs.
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
  /**
   * Uploads a file one time, for as long as its bytes move, which the upload watches itself.
   */
  readonly uploading: HttpClient.HttpClient;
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
 * A request that accepts the REST API's JSON, unless it names what it accepts itself (a release asset's bytes).
 */
const acceptingJson = (request: HttpClientRequest.HttpClientRequest) => {
  if (Headers.has(request.headers, 'accept')) {
    return request;
  }

  return HttpClientRequest.setHeader(request, 'accept', 'application/vnd.github+json');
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
 * What the connection is built from: the HTTP client, the one files are uploaded with, the API's address, the token
 * (read once, at the first request), the repository and where release-kit runs.
 */
interface ConnectionSettings {
  readonly apiUrl: string;
  readonly httpClient: HttpClient.HttpClient;
  readonly place: RunPlace;
  readonly repository: Effect.Effect<string, RepositoryUnknown>;
  readonly token: Effect.Effect<Option.Option<Redacted.Redacted>>;
  readonly uploadClient: HttpClient.HttpClient;
}

/**
 * The headers GitHub answered a failed try with (one {@link withTransientAnswersFailed} turned into a failure), none
 * where it did not answer; the retry schedule reads them.
 */
const headersOf = (outcome: HttpClientError.HttpClientError) => {
  return Option.map(Option.fromNullishOr(outcome.response), (response) => {
    return response.headers;
  });
};

/**
 * Whether GitHub refused a request because the token's rate limit is spent: 403 with `x-ratelimit-remaining: 0`.
 */
const isSpentRateLimit = (response: HttpClientResponse.HttpClientResponse) => {
  return response.status === 403 && Option.contains(Headers.get(response.headers, 'x-ratelimit-remaining'), '0');
};

/**
 * Whether a request failed for a spent rate limit.
 */
const failedForRateLimit = (error: unknown): error is StatusCodeFailure => {
  return isStatusCodeFailure(error) && isSpentRateLimit(error.reason.response);
};

/**
 * Fails an answer GitHub cannot give now (a 5xx, a 429, a spent rate limit), so that `HttpClient.retryTransient`
 * retries it on the same budget as a request that got no answer.
 */
const withTransientAnswersFailed = withResponsesFailed(Predicate.or(HttpClient.isTransientResponse, isSpentRateLimit));

/**
 * Reads the time a spent rate limit resets at, in seconds since the epoch.
 */
const decodeSeconds = Schema.decodeOption(DigitsNumberSchema);

/**
 * How long until a spent rate limit resets (`x-ratelimit-reset`, in seconds since the epoch), none where the answer
 * names no reset or one already past.
 */
const untilReset = (outcome: HttpClientError.HttpClientError, now: number) => {
  return pipe(
    headersOf(outcome),
    Option.flatMap(Headers.get('x-ratelimit-reset')),
    Option.flatMap(decodeSeconds),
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
  Schedule.modifyDelay(({ duration, input, now }: Schedule.Metadata<Duration.Duration, HttpClientError.HttpClientError>) => {
    return Effect.succeed(
      Option.match(untilReset(input, now), {
        onNone: Function.constant(duration),
        onSome: Duration.max(duration),
      }),
    );
  }),
  Schedule.while(({ input, now }: Schedule.Metadata<Duration.Duration, HttpClientError.HttpClientError>) => {
    return Option.match(untilReset(input, now), {
      onNone: Function.constant(true),
      onSome: Duration.isLessThanOrEqualTo(LONGEST_WAIT),
    });
  }),
);

/**
 * A client that tries a request again while GitHub cannot answer now, on one budget of {@link TRANSIENT_TRIES} tries
 * for its answers and its failures alike.
 */
const retryingTransient = (once: HttpClient.HttpClient) => {
  return once.pipe(
    withTransientAnswersFailed,
    HttpClient.retryTransient({
      retryOn: 'errors-only',
      schedule: GITHUB_PAUSES,
      times: TRANSIENT_TRIES - 1,
      while: failedForRateLimit,
    }),
  );
};

/**
 * A client whose requests go to the API's address with its headers, and the token where there is one.
 */
const speakingToGitHub = (httpClient: HttpClient.HttpClient, settings: ConnectionSettings) => {
  return httpClient.pipe(
    HttpClient.mapRequest(
      flow(
        addressedTo(settings.apiUrl),
        acceptingJson,
        HttpClientRequest.setHeaders({
          'user-agent': 'release-kit',
          'x-github-api-version': API_VERSION,
        }),
      ),
    ),
    HttpClient.mapRequestEffect(signedWith(settings.token)),
  );
};

/**
 * The connection to GitHub over an HTTP client and the one files are uploaded with, at the API's address and with the
 * token where there is one.
 */
export const gitHubConnection = (settings: ConnectionSettings): GitHubConnection => {
  const once = speakingToGitHub(settings.httpClient, settings).pipe(HttpClient.timeout(REQUEST_TIMEOUT));

  return {
    once,
    place: settings.place,
    repository: settings.repository,
    retrying: retryingTransient(once),
    uploading: speakingToGitHub(settings.uploadClient, settings),
  };
};
