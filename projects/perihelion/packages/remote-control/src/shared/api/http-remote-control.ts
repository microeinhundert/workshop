import { Duration, Effect, Function, Layer, Number, Option, Predicate, String } from 'effect';
import { FetchHttpClient, HttpClient, type HttpClientError, HttpClientRequest, type HttpClientResponse } from 'effect/http';

import { answerBody } from '#src/shared/api/remote-answer.ts';
import { unreachableAt } from '#src/shared/api/remote-unreachable.ts';
import { HTTP_SPAN } from '#src/shared/api/sentry-operations.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { RemoteCallRefused } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import { REMOTE_ANSWER_DEADLINE, type RemoteEndpoint } from '#src/shared/model/remote-endpoint.ts';

/**
 * Runs a request with the `fetch` options the context gives, but for its redirect: one is handed back as the answer,
 * never followed, so a command's body cannot be carried to another host by whatever answers on the stage's port.
 * `"manual"`, not `"error"`: a redirect `fetch` refuses fails as a bare transport error that cannot be told from a port
 * nothing listens on, while one handed back fails below with its status and target.
 */
const handingRedirectsBack = Effect.fnUntraced(function* <Value, Failure, Requirements>(request: Effect.Effect<Value, Failure, Requirements>) {
  const given = yield* Effect.serviceOption(FetchHttpClient.RequestInit);

  return yield* Effect.provideService(
    request,
    FetchHttpClient.RequestInit,
    FetchHttpClient.RequestInit.of({
      ...Option.getOrUndefined(given),
      redirect: 'manual',
    }),
  );
});

/**
 * Whether an answer is a redirect: a 3xx status, or the status 0 a browser gives a redirect it hands back unread
 * (`opaqueredirect`).
 */
const isRedirect: Predicate.Predicate<HttpClientResponse.HttpClientResponse> = ({ status }) => {
  return (
    status === 0 ||
    Number.between(status, {
      maximum: 399,
      minimum: 300,
    })
  );
};

/**
 * The failure of an answer that redirects: `RemoteCallRefused` with its status and the target it names.
 */
const redirected = (response: HttpClientResponse.HttpClientResponse) => {
  const target = Option.match(Option.fromUndefinedOr(response.headers.location), {
    onNone: () => {
      return `${response.status}`;
    },
    onSome: (location) => {
      return `${response.status} to ${location}`;
    },
  });

  return RemoteCallRefused.make({
    message: `Remote Control answered ${response.request.method} ${response.request.url} with a redirect (${target}), which the client never follows.`,
    status: response.status,
  });
};

/**
 * The HTTP client of the context as every request to Remote Control goes through it: it follows no redirect and fails
 * on one with `RemoteCallRefused`, and tells `fetch` not to follow one ({@link handingRedirectsBack}). A client of the
 * context that follows redirects itself (`HttpClient.followRedirects`) does so before this one sees the answer, so
 * following one is the caller's choice.
 */
const withoutRedirects = (httpClient: HttpClient.HttpClient) => {
  return httpClient.pipe(HttpClient.transformResponse(handingRedirectsBack), HttpClient.filterOrFail(Predicate.not(isRedirect), redirected));
};

/**
 * The HTTP request for a request to Remote Control: its verb on the route below the server's address, with the body
 * as JSON where it has one. The body is bytes of a known length, never a stream, so `fetch` sends it with
 * `Content-Length` and unchunked: the engine's server refuses a `PUT` without the header, and a browser's `fetch` sets
 * the header itself and lets no caller set it.
 */
const httpRequest = (origin: string, request: RemoteRequest) => {
  const bare = HttpClientRequest.make(request.verb)(String.concat(origin, request.route));

  return Option.match(request.body, {
    onNone: () => {
      return Effect.succeed(bare);
    },
    // A JSON value always serialises, so a failure here is a defect.
    onSome: (body) => {
      return Effect.orDie(HttpClientRequest.bodyJson(bare, body));
    },
  });
};

/**
 * Sends a request through the HTTP client to the origin and reads its answer, failing with `RemoteControlUnreachable`
 * where the server is out of reach or answers nothing in time, and with the client's own `RemoteCallRefused` where it
 * redirects. The request is this span alone, not one of the HTTP client too, and so carries no header of the trace: a
 * browser would ask the stage first whether it may send one, which Remote Control does not answer with a yes, and the
 * stage reads none.
 */
const sendThrough = (httpClient: HttpClient.HttpClient.With<HttpClientError.HttpClientError | RemoteCallRefused>, endpoint: RemoteEndpoint) => {
  const unreachable = unreachableAt(endpoint.host, endpoint.httpPort);
  const origin = `http://${endpoint.host}:${endpoint.httpPort}`;

  return Effect.fn('HttpRemoteControl.send', HTTP_SPAN)(
    function* (request: RemoteRequest) {
      const outgoing = yield* httpRequest(origin, request);
      const response = yield* Effect.provideService(httpClient.execute(outgoing), HttpClient.TracerDisabledWhen, Function.constTrue);
      const text = yield* response.text;
      const body = yield* answerBody(text);

      return {
        body,
        status: response.status,
      };
    },
    Effect.catchTag('HttpClientError', (error) => {
      return Effect.fail(unreachable(`could not be reached: ${error.reason._tag}`));
    }),
    Effect.timeoutOrElse({
      duration: REMOTE_ANSWER_DEADLINE,
      orElse: () => {
        return Effect.fail(unreachable(`gave no answer within ${Duration.format(REMOTE_ANSWER_DEADLINE)}`));
      },
    }),
    withOutcome,
  );
};

/**
 * Remote Control over its HTTP server at the endpoint, through the HTTP client of the context: a browser's `fetch`
 * or Node's.
 */
const makeHttpRemoteControl = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const httpClient = yield* HttpClient.HttpClient;

  return RemoteControl.of({
    send: sendThrough(withoutRedirects(httpClient), endpoint),
  });
});

/**
 * Remote Control over its HTTP server at the endpoint (`STAGE_ENDPOINT` on this machine); it needs an
 * `HttpClient`, such as `FetchHttpClient.layer`.
 */
export const httpRemoteControlLayer = (endpoint: RemoteEndpoint) => {
  return Layer.effect(RemoteControl, makeHttpRemoteControl(endpoint));
};
