import { Array, Context, Duration, Effect, Function, Match, Option, pipe, Schema, Stream, String, Tuple } from 'effect';
import { Headers, type HttpClient, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import type { RunPlace } from '#src/shared/api/run-place.ts';
import { answerOfStatusFailure, REQUEST_TIMEOUT, TRANSIENT_TRIES } from '#src/shared/api/transient-retry.ts';
import { GitHubAnswerBroken, GitHubBrokenOff, GitHubRefused, GitHubRejected, GitHubRepositoryUnknown, GitHubRequestFailed, GitHubUnanswered, GitHubUnavailable, GitHubUnreadable } from '#src/shared/model/github-failures.ts';
import { gitHubStatusClass } from '#src/shared/model/platform-failure-class.ts';

/**
 * The most items a page of a GitHub listing holds.
 */
export const PER_PAGE = 100;

/**
 * One request to GitHub: what release-kit was doing (for a failure's message) and the token permission it needs (for
 * the fix of a refusal).
 */
export interface GitHubCall {
  /**
   * How long reading the answer may take, 30 seconds where none is given; a download takes longer.
   */
  readonly answerTime?: Duration.Duration;
  readonly doing: string;
  /**
   * Ends the wait for GitHub's answer with its failure: an upload that no longer moves. None for a request whose
   * client times it out.
   */
  readonly failed?: Effect.Effect<never, GitHubRequestFailed | GitHubUnavailable>;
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
const decodeRefusal = Schema.decodeOption(Schema.fromJsonString(RefusalBodySchema));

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
const jobRefusalFix = (status: number, permission: string) => {
  return Match.value(status).pipe(
    Match.when(401, Function.constant('Give release-kit a valid token in `GITHUB_TOKEN`: the workflow passes `github.token`, which GitHub Actions makes for every job.')),
    Match.whenOr(403, 404, () => {
      return `Grant the workflow token \`${permission}\` in the job's \`permissions\`, and check that \`GITHUB_REPOSITORY\` names the repository.`;
    }),
    Match.orElse(Function.constant('Correct what GitHub names in its answer, then rerun the job.')),
  );
};

/**
 * The fix of a refusal on a maintainer's machine, where the token is theirs (`gh`'s or `GITHUB_TOKEN`), not the
 * workflow's.
 */
const machineRefusalFix = (status: number, permission: string) => {
  return Match.value(status).pipe(
    Match.when(401, Function.constant('Give release-kit your GitHub token: sign in with `gh auth login`, or export `GITHUB_TOKEN`.')),
    Match.whenOr(403, 404, () => {
      return `Use a GitHub token with \`${permission}\` access to the repository (sign in with \`gh auth login\` as someone who has it, or export \`GITHUB_TOKEN\`), and check that the repository (\`GITHUB_REPOSITORY\`, or the checkout's \`origin\`) is the right one.`;
    }),
    Match.orElse(Function.constant('Correct what GitHub names in its answer, then run the command again.')),
  );
};

/**
 * Where the request that GitHub refused was sent from, which decides its fix: a job's workflow token or a maintainer's
 * own. `exchange` sets it from the connection.
 */
const RefusalPlace = Context.Reference<RunPlace>('@microeinhundert/release-kit/shared/api/github-rest/RefusalPlace', {
  defaultValue: Function.constant<RunPlace>('job'),
});

/**
 * The fix of a request GitHub refused with a status that needs a person, for where it was sent from.
 */
const refusalFix = (status: number, permission: string, place: RunPlace) => {
  if (place !== 'machine') {
    return jobRefusalFix(status, permission);
  }

  return machineRefusalFix(status, permission);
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
 * The reason of a refusal: a missing permission for 403 and 404, which a read that may stay unread recovers from, a
 * rejection for any other status.
 */
const refusalReason = (status: number) => {
  if (status === 403 || status === 404) {
    return GitHubRefused.make({
      status,
    });
  }

  return GitHubRejected.make({
    status,
  });
};

/**
 * The failure of a response that is not a success and that the call does not read itself: transient for a GitHub
 * that cannot answer now, actionable with the fix for the status otherwise.
 */
export const refusedBy = (call: GitHubCall) => {
  return Effect.fnUntraced(function* (response: HttpClientResponse.HttpClientResponse) {
    const reason = yield* refusalMessage(response);
    const refusalPlace = yield* RefusalPlace;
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
          fix: refusalFix(response.status, call.permission, refusalPlace),
          message,
          reason: refusalReason(response.status),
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
 * Whether a request is tried again while GitHub cannot answer now: a read, or a write that sets the same state again
 * (`PUT`, `PATCH`, `DELETE`). A create (`POST`) is sent once, since GitHub may have made it before its
 * answer was lost; the step's probe finds it on the rerun.
 */
const isRetried = (request: HttpClientRequest.HttpClientRequest) => {
  return request.method !== 'POST';
};

/**
 * The failure of a GitHub that did not answer in the end: a rerun clears it.
 */
const unanswered = (failure: GitHubUnavailable, retried: boolean) => {
  const said = pipe(failure.message, String.replace(/\.$/u, ''));

  if (retried) {
    return GitHubRequestFailed.make({
      fix: 'Rerun the job once GitHub answers again.',
      message: `${said}; GitHub still did not answer after up to ${TRANSIENT_TRIES} tries.`,
      reason: GitHubUnanswered.make({}),
    });
  }

  return GitHubRequestFailed.make({
    fix: 'Rerun the job once GitHub answers again; the rerun finds what GitHub may have made of this request.',
    message: `${said}; release-kit sent it once, since GitHub may have acted on it.`,
    reason: GitHubUnanswered.make({}),
  });
};

/**
 * The failure of an answer GitHub began and did not finish: not tried again, whatever the request, since the answer
 * time is spent or the answer was cut; a rerun clears it.
 */
const brokenOff = (failure: GitHubAnswerBroken) => {
  const said = pipe(failure.message, String.replace(/\.$/u, ''));

  return GitHubRequestFailed.make({
    fix: 'Rerun the job once GitHub answers again.',
    message: `${said}; release-kit did not try it again, since GitHub had begun its answer.`,
    reason: GitHubBrokenOff.make({}),
  });
};

/**
 * The fix of a request that failed on a person's machine for a reason a job is rerun for; none for one whose fix names
 * the next step there as it is.
 */
const machineFix = (reason: GitHubRequestFailed['reason']) => {
  return Match.value(reason).pipe(
    Match.tag('GitHubBrokenOff', 'GitHubUnanswered', Function.constant(Option.some('Run the command again once GitHub answers again; it goes on from what GitHub has.'))),
    Match.tag('GitHubFileFailed', Function.constant(Option.some('Check that this user can read and write the file, then run the command again.'))),
    Match.tag('GitHubUnreadable', Function.constant(Option.some('Run the command again; should GitHub keep answering so, report it to release-kit with this message.'))),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a failure is that of a request to GitHub.
 */
const isRequestFailed = Schema.is(GitHubRequestFailed);

/**
 * A failure of a request with the fix for where it was sent from: written for a job, whose fix is a rerun, and worded
 * anew on a person's machine ({@link machineFix}).
 */
export const wordedFor = (place: RunPlace) => {
  return <Failure>(failure: Failure | GitHubRequestFailed) => {
    if (place !== 'machine' || !isRequestFailed(failure)) {
      return failure;
    }

    return Option.match(machineFix(failure.reason), {
      onNone: Function.constant(failure),
      onSome: (fix) => {
        return GitHubRequestFailed.make({
          fix,
          message: failure.message,
          reason: failure.reason,
        });
      },
    });
  };
};

/**
 * Sends a request on a client and reads its answer with `read` within the call's answer time (30 seconds where it
 * names none); a GitHub that did not answer, or did not finish its answer, cannot answer now.
 */
const sendAndRead = Effect.fnUntraced(function* <Value, Failure>(client: HttpClient.HttpClient, call: GitHubCall, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure | GitHubAnswerBroken | GitHubUnavailable>) {
  const response = yield* client.execute(call.request).pipe(
    // An answer that outlasted the retries (a 5xx, a 429, a spent rate limit) is read as the refusal it is.
    answerOfStatusFailure,
    Effect.mapError((error) => {
      return GitHubUnavailable.make({
        message: `GitHub could not be reached (${error.reason._tag}), ${call.doing}.`,
      });
    }),
    Effect.raceFirst(call.failed ?? Effect.never),
  );

  const answerTime = call.answerTime ?? REQUEST_TIMEOUT;

  return yield* read(response).pipe(
    Effect.timeoutOrElse({
      duration: answerTime,
      orElse: () => {
        return Effect.fail(
          GitHubAnswerBroken.make({
            message: `GitHub did not finish its answer within ${Duration.toSeconds(answerTime)} seconds, ${call.doing}.`,
          }),
        );
      },
    }),
  );
});

/**
 * Sends a request to GitHub and reads its answer with `read`: a GitHub that cannot answer now (the network, a server
 * error, 429, a spent rate limit, no answer begun within 30 seconds) is retried for a read or an update (see
 * {@link isRetried}) on the bounded transient schedule, honouring `Retry-After` and a rate limit's reset, and then
 * fails as one that needs a rerun. An answer begun but not read within the call's answer time (30 seconds where it
 * names none; a download gets 10 minutes), or one GitHub breaks off midway, is not retried: it fails at once as one
 * that needs a rerun. Any other refusal fails at once with its fix. On a person's machine a rerun reads as running the
 * command again ({@link wordedFor}).
 */
export const exchange = <Value, Failure>(connection: GitHubConnection, call: GitHubCall, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure | GitHubAnswerBroken | GitHubUnavailable>) => {
  const retried = isRetried(call.request);
  const client = retried ? connection.retrying : connection.once;

  return sendAndRead(client, call, read).pipe(
    Effect.provideService(RefusalPlace, connection.place),
    Effect.catchIf(Schema.is(GitHubUnavailable), (failure) => {
      return Effect.fail(unanswered(failure, retried));
    }),
    Effect.catchIf(Schema.is(GitHubAnswerBroken), (failure) => {
      return failure.pipe(brokenOff, Effect.fail);
    }),
    Effect.mapError(wordedFor(connection.place)),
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
      reason: GitHubUnreadable.make({}),
    });
  };
};

/**
 * The repository release-kit releases from, as `owner/name` (`GITHUB_REPOSITORY`, or a maintainer's checkout's
 * `origin`).
 */
export const repositorySlugOf = (connection: GitHubConnection) => {
  return Effect.mapError(connection.repository, (failure) => {
    return GitHubRequestFailed.make({
      fix: failure.fix,
      message: failure.message,
      reason: GitHubRepositoryUnknown.make({}),
    });
  });
};

/**
 * The repository release-kit releases from (`GITHUB_REPOSITORY`, or a maintainer's checkout's `origin`): its owner
 * and its REST path.
 */
export const currentRepositoryOf = (connection: GitHubConnection) => {
  return Effect.map(repositorySlugOf(connection), (slug) => {
    return {
      owner: pipe(slug, String.split('/'), Array.headNonEmpty),
      url: `/repos/${slug}`,
    };
  });
};

/**
 * The REST path of the repository release-kit releases from, which the connection prefixes with the API's address.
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
  const pages = Stream.paginate(1, (number: number) => {
    return Effect.map(page(number), (items) => {
      const next = items.length < PER_PAGE ? Option.none<number>() : Option.some(number + 1);

      return Tuple.make(items, next);
    });
  });

  return Stream.runCollect(pages);
};
