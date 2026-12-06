import { decodeJson, encodeJson, type WireValue } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect, Function, Match, Option, pipe, Predicate, Redacted, Ref, type Schema, Struct } from 'effect';
import { HttpClient, HttpClientError, type HttpClientRequest, HttpClientResponse } from 'effect/http';

import type { JiraConnection } from '#src/features/jira/api/jira-client.ts';
import { jiraTracker } from '#src/features/jira/lib/jira-tracker.ts';
import { decodeJiraConfig, type JiraConfigInput } from '#src/features/jira/model/jira-config.ts';

/**
 * A response of Jira recorded for one request: the method and path it answers, its status (or `network` for a request
 * that never reached Jira, `hang` for one Jira never answers) and its JSON body, or a body that never ends.
 */
export interface Recording {
  readonly body?: WireValue;
  readonly method: string;
  readonly path: string;
  /**
   * Whether the body never ends, in place of the JSON body.
   */
  readonly stalled?: boolean;
  readonly status: 'hang' | 'network' | number;
}

/**
 * A request the adapter sent: its method, URL, headers and JSON body (`null` without one).
 */
export interface SentRequest {
  readonly body: Schema.Json;
  readonly headers: HttpClientRequest.HttpClientRequest['headers'];
  readonly method: string;
  readonly url: URL;
}

/**
 * The API token the stand-in account signs in with; a test asserts it appears nowhere but the `Authorization` header.
 */
export const TEST_TOKEN = 'token-7f3a9c';

/**
 * The email address of the stand-in account.
 */
export const TEST_EMAIL = 'agent@example.com';

/**
 * The configuration of the stand-in Jira site.
 */
export const TEST_CONFIG: JiraConfigInput = {
  credentials: {
    emailVariable: 'TEST_JIRA_EMAIL',
    tokenVariable: 'TEST_JIRA_TOKEN',
  },
  fields: {
    estimate: 'customfield_10016',
    sprint: 'customfield_10020',
  },
  linkTypes: {
    blocks: 'Blocks',
  },
  site: 'https://example.atlassian.net',
  statuses: {
    review: ['In Review', 'Code Review'],
  },
  writes: {
    cliPatterns: [String.raw`\bjira issue (create|edit|move)\b`],
    createPatterns: [String.raw`\bjira issue create\b`],
    mcpTools: ['mcp__atlassian__editJiraIssue'],
  },
};

/**
 * The JSON body of a request, `null` without one.
 */
const bodyOf = (request: HttpClientRequest.HttpClientRequest) => {
  return Match.value(request.body).pipe(
    Match.tag('Uint8Array', (body) => {
      return Effect.orDie(decodeJson(new TextDecoder().decode(body.body)));
    }),
    Match.orElse(Function.constant(Effect.succeed(null))),
  );
};

/**
 * The failure of a request that never reached Jira.
 */
const networkFailure = (request: HttpClientRequest.HttpClientRequest) => {
  return Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        description: 'connection reset',
        request,
      }),
    }),
  );
};

/**
 * A body that sends nothing and never ends.
 */
const stalledBody = () => {
  return new ReadableStream<Uint8Array>();
};

/**
 * The response of a recording with the given status: its body as JSON text, none, or one that never ends.
 */
const respond = Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest, status: number, recording: Recording) {
  const text = Predicate.isNullish(recording.body) ? null : yield* Effect.orDie(encodeJson(recording.body));
  const body = recording.stalled === true ? stalledBody() : text;

  return HttpClientResponse.fromWeb(
    request,
    new Response(body, {
      headers: {
        'content-type': 'application/json',
      },
      status,
    }),
  );
});

/**
 * The response of a recording, or the transport failure of a `network` one.
 */
const answer = (request: HttpClientRequest.HttpClientRequest, recording: Recording) => {
  return Match.value(recording.status).pipe(
    Match.when('network', () => {
      return networkFailure(request);
    }),
    Match.when('hang', Function.constant(Effect.never)),
    Match.orElse((status) => {
      return respond(request, status, recording);
    }),
  );
};

/**
 * The recording a test gave for a request: the first unused one of its method and path, used up, or else a 500 that
 * names the request, so a test sees an unexpected request fail.
 */
const takeRecording = (pending: Ref.Ref<readonly Recording[]>, method: string, path: string) => {
  const fallback: Recording = {
    body: {
      errorMessages: [`no recording for ${method} ${path}`],
    },
    method,
    path,
    status: 500,
  };

  return Ref.modify(pending, (left) => {
    const index = Array.findFirstIndex(left, (candidate) => {
      return candidate.method === method && candidate.path === path;
    });

    return Option.match(index, {
      onNone: Function.constant([fallback, left]),
      onSome: (found) => {
        return [Option.getOrElse(Array.get(left, found), Function.constant(fallback)), Array.remove(left, found)];
      },
    });
  });
};

/**
 * A stand-in Jira: an HTTP client that answers each request with the first unused recording of its method and path,
 * in order, and records every request it gets.
 */
export const recordedJira = Effect.fnUntraced(function* (recordings: readonly Recording[]) {
  const pending = yield* Ref.make(recordings);
  const sent = yield* Ref.make<readonly SentRequest[]>([]);

  const client = HttpClient.make((request, url) => {
    return Effect.gen(function* () {
      const body = yield* bodyOf(request);

      yield* Ref.update(
        sent,
        Array.append({
          body,
          headers: request.headers,
          method: request.method,
          url,
        }),
      );

      const recording = yield* takeRecording(pending, request.method, url.pathname);

      return yield* answer(request, recording);
    });
  });

  return {
    client,
    sent: Ref.get(sent),
  };
});

/**
 * The request a stand-in Jira got at the given position; a test whose code sent fewer fails loudly.
 */
export const sentAt = (sent: Effect.Effect<readonly SentRequest[]>, index: number) => {
  return Effect.flatMap(sent, (requests) => {
    return pipe(Array.get(requests, index), Effect.fromOption, Effect.orDie);
  });
};

/**
 * The Jira tracker on a stand-in Jira with the given recordings and the test configuration (with the given changes),
 * signed in as the stand-in account; with the requests it sent.
 */
export const jiraWithRecordings = Effect.fnUntraced(function* (recordings: readonly Recording[], changes: Partial<JiraConfigInput> = {}) {
  const jira = yield* recordedJira(recordings);
  const config = yield* Effect.orDie(decodeJiraConfig(Struct.assign(TEST_CONFIG, changes)));

  const connection: JiraConnection = {
    client: jira.client,
    config,
    credentials: Option.some({
      email: TEST_EMAIL,
      token: Redacted.make(TEST_TOKEN),
    }),
  };

  return {
    sent: jira.sent,
    tracker: jiraTracker(connection),
  };
});
