import { Array, Effect, Function, Match, Option, pipe, type Redacted, Schema, String } from 'effect';
import { Headers, type HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import { currentRepository } from '#src/shared/api/current-repository.ts';
import { retryTransient, TRANSIENT_TRIES } from '#src/shared/api/transient-retry.ts';
import { GitHubRequestFailed, GitHubUnavailable } from '#src/shared/model/github-failures.ts';
import { gitHubStatusClass } from '#src/shared/model/platform-failure-class.ts';

/**
 * The REST API's version release-kit is written against.
 */
const API_VERSION = '2022-11-28';

/**
 * The most items a page of a GitHub listing holds.
 */
export const PER_PAGE = 100;

/**
 * What every request to GitHub needs: the HTTP client, the API's address (`GITHUB_API_URL`, GitHub's own outside
 * GitHub Enterprise Server) and the workflow token, absent outside a job, where public repositories still answer reads.
 */
export interface GitHubConnection {
  readonly apiUrl: string;
  readonly httpClient: HttpClient.HttpClient;
  readonly token: Option.Option<Redacted.Redacted>;
}

/**
 * One request to GitHub: what release-kit was doing (for a failure's message) and the token permission it needs (for
 * the fix of a refusal).
 */
export interface GitHubCall {
  readonly doing: string;
  readonly permission: string;
  readonly request: HttpClientRequest.HttpClientRequest;
}

/**
 * The body GitHub refuses a request with.
 */
const RefusalBodySchema = Schema.Struct({
  message: Schema.String,
});

/**
 * Reads the message of a refusal's body.
 */
const decodeRefusal = Schema.decodeUnknownOption(Schema.fromJsonString(RefusalBodySchema));

/**
 * GitHub's message in a refusal's body, none where it gave none.
 */
export const refusalMessage = Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
  const text = yield* Effect.option(response.text);

  return pipe(
    text,
    Option.flatMap(decodeRefusal),
    Option.map((body) => {
      return body.message;
    }),
  );
});

/**
 * The fix of a request GitHub refused with a status that needs a person: a token for 401, the permission for 403 and
 * 404 (GitHub hides what a token may not see), GitHub's own words otherwise.
 */
const refusalFix = (status: number, permission: string) => {
  return Match.value(status).pipe(
    Match.when(401, Function.constant('Give release-kit a valid token in `GITHUB_TOKEN`: the workflow passes `github.token`, which GitHub Actions makes for every job.')),
    Match.whenOr(403, 404, () => {
      return `Grant the workflow token \`${permission}\` in the job's \`permissions\`, and check that \`GITHUB_REPOSITORY\` names the repository.`;
    }),
    Match.orElse(Function.constant('Correct what GitHub names in its answer, then rerun the job.')),
  );
};

/**
 * What GitHub answered: the status, with its message where it gave one, and what release-kit was doing.
 */
const answerText = (status: number, reason: Option.Option<string>, doing: string) => {
  const message = Option.match(reason, {
    onNone: Function.constant(''),
    onSome: (given) => {
      return `: ${given}`;
    },
  });

  return `GitHub answered ${status}${message}, ${doing}.`;
};

/**
 * The failure of a response that is not a success and that the call does not read itself: transient for a GitHub
 * that cannot answer now, actionable with the fix for the status otherwise.
 */
export const refusedBy = (call: GitHubCall) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const reason = yield* refusalMessage(response);
    const message = answerText(response.status, reason, call.doing);
    const failureClass = gitHubStatusClass(response.status, Headers.get(response.headers, 'x-ratelimit-remaining'));

    return yield* Match.value(failureClass).pipe(
      Match.when('transient', () => {
        return GitHubUnavailable.make({
          message,
        });
      }),
      Match.orElse(() => {
        return GitHubRequestFailed.make({
          fix: refusalFix(response.status, call.permission),
          message,
        });
      }),
    );
  });
};

/**
 * Reads a success with the given read, failing any other answer as a refusal.
 */
export const onSuccess = <Value, Failure>(call: GitHubCall, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure>) => {
  return (response: HttpClientResponse.HttpClientResponse) => {
    return HttpClientResponse.matchStatus(response, {
      '2xx': read,
      orElse: refusedBy(call),
    });
  };
};

/**
 * Sends a request once, with the API's headers and the token where there is one; a request that does not reach GitHub
 * is transient.
 */
const sendOnce = (connection: GitHubConnection, call: GitHubCall) => {
  const headed = call.request.pipe(
    HttpClientRequest.setHeaders({
      accept: 'application/vnd.github+json',
      'user-agent': 'release-kit',
      'x-github-api-version': API_VERSION,
    }),
  );

  const signed = Option.match(connection.token, {
    onNone: Function.constant(headed),
    onSome: (token) => {
      return HttpClientRequest.bearerToken(headed, token);
    },
  });

  return Effect.mapError(connection.httpClient.execute(signed), (error) => {
    return GitHubUnavailable.make({
      message: `GitHub could not be reached (${error.reason._tag}), ${call.doing}.`,
    });
  });
};

/**
 * Sends a request to GitHub and reads its answer with `read`: a GitHub that cannot answer now (the network, a server
 * error, 429, a spent rate limit) is retried on the bounded transient schedule and then fails as one that needs a
 * rerun; any other refusal fails at once with its fix.
 */
export const exchange = <Value, Failure>(connection: GitHubConnection, call: GitHubCall, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure | GitHubUnavailable>) => {
  return Effect.flatMap(sendOnce(connection, call), read).pipe(
    retryTransient('GitHubUnavailable'),
    Effect.catchIf(Schema.is(GitHubUnavailable), (failure) => {
      return Effect.fail(
        GitHubRequestFailed.make({
          fix: 'Rerun the job once GitHub answers again.',
          message: `${pipe(failure.message, String.replace(/\.$/u, ''))}; GitHub still did not answer after ${TRANSIENT_TRIES} tries.`,
        }),
      );
    }),
  );
};

/**
 * The failure of an answer GitHub gave that release-kit cannot read.
 */
export const unreadable = (doing: string) => {
  return (error: { readonly message: string }) => {
    return GitHubRequestFailed.make({
      fix: 'Rerun the job; should GitHub keep answering so, report it to release-kit with this message.',
      message: `GitHub's answer could not be read, ${doing}: ${error.message}`,
    });
  };
};

/**
 * The repository release-kit releases from (`GITHUB_REPOSITORY`): its owner and its REST address.
 */
export const currentRepositoryOf = (connection: GitHubConnection) => {
  return Effect.mapBoth(currentRepository, {
    onFailure: (failure) => {
      return GitHubRequestFailed.make({
        fix: failure.fix,
        message: failure.message,
      });
    },
    onSuccess: (slug) => {
      return {
        owner: pipe(slug, String.split('/'), Array.headNonEmpty),
        url: `${connection.apiUrl}/repos/${slug}`,
      };
    },
  });
};

/**
 * The REST address of the repository release-kit releases from (`GITHUB_REPOSITORY`).
 */
export const repositoryUrl = (connection: GitHubConnection) => {
  return Effect.map(currentRepositoryOf(connection), (repository) => {
    return repository.url;
  });
};

/**
 * A path segment for each part of a name with slashes, such as a tag `@acme/widgets@1.3.0`.
 */
export const pathOf = (name: string) => {
  return pipe(name, String.split('/'), Array.map(encodeURIComponent), Array.join('/'));
};

/**
 * Every item of a listing, page by page until a page holds fewer than {@link PER_PAGE} items.
 */
export const allPages = <Item, Failure>(page: (number: number) => Effect.Effect<readonly Item[], Failure>) => {
  /**
   * The items from a page on, after those gathered before it.
   */
  const from = (number: number, earlier: readonly Item[]): Effect.Effect<readonly Item[], Failure> => {
    return Effect.flatMap(page(number), (items) => {
      const gathered = Array.appendAll(earlier, items);

      if (items.length < PER_PAGE) {
        return Effect.succeed(gathered);
      }

      return from(number + 1, gathered);
    });
  };

  return from(1, []);
};
