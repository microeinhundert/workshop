import { Array, Duration, Effect, Function, Match, Option, pipe, Record, type Redacted } from 'effect';
import { type HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';

import type { JiraConfig } from '#src/features/jira/model/jira-config.ts';
import { type JiraErrorBody, JiraErrorBodySchema } from '#src/features/jira/model/jira-records.ts';
import { callFailureFields, type ExternalFailure, ExternalNotFound, ExternalProtocolViolated, ExternalRefused, ExternalSetupFailed, ExternalTimedOut, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';
import type { RefusalKind } from '#src/shared/model/protocol-message.ts';
import { checkedRegExp, wrapped } from '#src/shared/model/regexp-text.ts';

/**
 * The name the Jira adapter's failures give in place of an executable's path.
 */
export const JIRA_ADAPTER = 'jira';

/**
 * How long one request to Jira may take before the call fails with `ExternalTimedOut`.
 */
export const JIRA_DEADLINE = Duration.seconds(30);

/**
 * The account the adapter signs its requests with: an email address and its API token.
 */
export interface JiraCredentials {
  readonly email: string;
  readonly token: Redacted.Redacted;
}

/**
 * What every request to Jira needs: the HTTP client, the configuration, and the credentials, absent when their
 * environment variables are not set.
 */
export interface JiraConnection {
  readonly client: HttpClient.HttpClient;
  readonly config: JiraConfig;
  readonly credentials: Option.Option<JiraCredentials>;
}

/**
 * The fields of a failure of the given operation, with the given problem after the adapter and the operation.
 */
const failureFields = (operation: string, problem: string) => {
  return callFailureFields(JIRA_ADAPTER, operation, problem);
};

/**
 * The failure of an operation Jira refused, for the given reason, as an external adapter's refusal of that kind.
 */
export const jiraRefusal = (operation: string, kind: RefusalKind, reason: string) => {
  return Match.value(kind).pipe(
    Match.when('not_found', () => {
      return ExternalNotFound.make(failureFields(operation, `not found: ${reason}`));
    }),
    Match.when('unsupported', () => {
      return ExternalUnsupported.make(failureFields(operation, `unsupported: ${reason}`));
    }),
    Match.whenOr('auth', 'invalid', 'network', (refused) => {
      return ExternalRefused.make({
        ...failureFields(operation, `refused (${refused}): ${reason}`),
        kind: refused,
      });
    }),
    Match.exhaustive,
  );
};

/**
 * The failure of an answer of Jira the adapter cannot read, such as a body of the wrong form or a page cursor it sent
 * before.
 */
export const jiraViolation = (operation: string, problem: string) => {
  return ExternalProtocolViolated.make(failureFields(operation, `unexpected answer from Jira: ${problem}`));
};

/**
 * Whether a status refuses the credentials: 401 (missing or expired) or 403 (not allowed).
 */
const isAuthStatus = (status: number) => {
  return status === 401 || status === 403;
};

/**
 * Whether a status says Jira cannot answer now: 429 (too many requests) or a server error.
 */
const isUnavailableStatus = (status: number) => {
  return status === 429 || status >= 500;
};

/**
 * The kind of refusal a status of Jira's answer is: the credentials (401, 403), a missing issue (404), a Jira that
 * cannot answer now (429, 5xx), or else the request itself.
 */
const refusalKindOf = (status: number): RefusalKind => {
  return Match.value(status).pipe(
    Match.when(isAuthStatus, Function.constant<RefusalKind>('auth')),
    Match.when(404, Function.constant<RefusalKind>('not_found')),
    Match.when(isUnavailableStatus, Function.constant<RefusalKind>('network')),
    Match.orElse(Function.constant<RefusalKind>('invalid')),
  );
};

/**
 * Jira's reasons in the body of a refusal: its messages, then its messages by field.
 */
const reasonsOf = (error: JiraErrorBody) => {
  const byField = Array.map(Record.toEntries(error.errors ?? {}), ([field, message]) => {
    return `${field}: ${message}`;
  });

  return Array.appendAll(error.errorMessages ?? [], byField);
};

/**
 * What Jira answered: the status, with its reasons when it gave any.
 */
const answerOf = (status: number, body: Option.Option<JiraErrorBody>) => {
  const reasons = pipe(body, Option.map(reasonsOf), Option.getOrElse(Array.empty<string>));

  return Array.match(reasons, {
    onEmpty: Function.constant(`Jira answered ${status}`),
    onNonEmpty: (given) => {
      return `Jira answered ${status}: ${Array.join(given, '; ')}`;
    },
  });
};

/**
 * Reads the body Jira refuses a request with.
 */
const decodeErrorBody = HttpClientResponse.schemaBodyJson(JiraErrorBodySchema);

/**
 * The failure of a response whose status is not a success: its kind by the status, with Jira's reasons, and for refused
 * credentials what to do about them.
 */
const refusedResponse = Effect.fnUntraced(function* (jira: JiraConnection, operation: string, response: HttpClientResponse.HttpClientResponse) {
  const body = yield* decodeErrorBody(response).pipe(Effect.option);
  const kind = refusalKindOf(response.status);
  const answer = answerOf(response.status, body);

  if (kind !== 'auth') {
    return yield* jiraRefusal(operation, kind, answer);
  }

  const { emailVariable, tokenVariable } = jira.config.credentials;

  return yield* jiraRefusal(operation, kind, `${answer}; check that ${emailVariable} and ${tokenVariable} hold the account's email address and a current API token`);
});

/**
 * The credentials, or a setup failure that names the variables to set: no request goes out without them.
 */
const requireCredentials = (jira: JiraConnection, operation: string) => {
  const { emailVariable, tokenVariable } = jira.config.credentials;

  return Effect.mapError(Effect.fromOption(jira.credentials), () => {
    return ExternalSetupFailed.make(failureFields(operation, `setup failed: no credentials: set ${emailVariable} and ${tokenVariable}`));
  });
};

/**
 * One request of an operation to Jira, its path relative to the site.
 */
export interface JiraCall {
  readonly operation: string;
  readonly request: HttpClientRequest.HttpClientRequest;
}

/**
 * Sends a request to the site, signed with the account's credentials in the `Authorization` header only: a response
 * that is not a success fails as a refusal of its kind (`auth`, `not_found`, `network`, `invalid`) with Jira's reasons,
 * and a request that does not reach Jira as `network`. It sets no deadline: a call puts `withJiraDeadline` around
 * everything it reads, its body included.
 */
const exchange = Effect.fnUntraced(function* (jira: JiraConnection, { operation, request }: JiraCall) {
  const credentials = yield* requireCredentials(jira, operation);
  const signed = request.pipe(HttpClientRequest.prependUrl(jira.config.site), HttpClientRequest.basicAuth(credentials.email, credentials.token), HttpClientRequest.acceptJson);

  const response = yield* Effect.mapError(jira.client.execute(signed), (error) => {
    return jiraRefusal(operation, 'network', `Jira is out of reach: ${error.reason._tag}`);
  });

  const answered: Effect.Effect<HttpClientResponse.HttpClientResponse, ExternalFailure> = HttpClientResponse.matchStatus(response, {
    '2xx': (ok: HttpClientResponse.HttpClientResponse) => {
      return Effect.succeed(ok);
    },
    orElse: (refused) => {
      return refusedResponse(jira, operation, refused);
    },
  });

  return yield* answered;
});

/**
 * Bounds a call of the given operation, from its request to the end of the answer it reads, by `JIRA_DEADLINE`: a call
 * still running then fails with `ExternalTimedOut`.
 */
export const withJiraDeadline = (operation: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.timeoutOrElse(effect, {
      duration: JIRA_DEADLINE,
      orElse: () => {
        return Effect.fail(ExternalTimedOut.make(failureFields(operation, `no answer within ${Duration.format(JIRA_DEADLINE)}`)));
      },
    });
  };
};

/**
 * Sends a request whose answer the call does not read, within `JIRA_DEADLINE`.
 */
export const sendJira = (jira: JiraConnection, call: JiraCall) => {
  return exchange(jira, call).pipe(withJiraDeadline(call.operation));
};

/**
 * Reads the body of a response, as `HttpClientResponse.schemaBodyJson(schema)` built at module scope does.
 */
type BodyDecoder<Value> = (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Error>;

/**
 * Reads the body of a response with the given decoder; a body of another form fails as an answer the adapter cannot
 * read.
 */
export const readBody = <Value>(operation: string, response: HttpClientResponse.HttpClientResponse, decode: BodyDecoder<Value>) => {
  return Effect.mapError(decode(response), (error) => {
    return jiraViolation(operation, error.message);
  });
};

/**
 * Sends a request and reads the body of its answer with the given decoder, both within `JIRA_DEADLINE`, so a body that
 * never ends fails the call too.
 */
export const readJira = <Value>(jira: JiraConnection, call: JiraCall, decode: BodyDecoder<Value>) => {
  return Effect.flatMap(exchange(jira, call), (response) => {
    return readBody(call.operation, response, decode);
  }).pipe(withJiraDeadline(call.operation));
};

/**
 * Sends a request and hands its answer to the given reader, both within `JIRA_DEADLINE`.
 */
export const answerJira = <Value, Failure>(jira: JiraConnection, call: JiraCall, read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<Value, Failure>) => {
  return Effect.flatMap(exchange(jira, call), read).pipe(withJiraDeadline(call.operation));
};

/**
 * Fails an operation whose issue key does not have the configured key pattern, before any request.
 */
export const requireKey = (jira: JiraConnection, operation: string, key: string) => {
  const pattern = checkedRegExp(
    wrapped(jira.config.keyPattern, (text) => {
      return `^(?:${text})$`;
    }),
  );

  if (pattern.test(key)) {
    return Effect.succeed(key);
  }

  return Effect.fail(jiraRefusal(operation, 'invalid', `${key} is not an issue key (${jira.config.keyPattern})`));
};

/**
 * The URL of an issue on the site.
 */
export const issueUrl = (config: JiraConfig, key: string) => {
  return `${config.site}/browse/${key}`;
};

/**
 * The path of an issue's resource, or of one below it, its key escaped.
 */
export const issuePath = (key: string, below = '') => {
  return `/rest/api/3/issue/${encodeURIComponent(key)}${below}`;
};
