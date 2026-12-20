import { Duration, Effect, Layer, Option, String } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';

import { answerBody } from '#src/shared/api/remote-answer.ts';
import { unreachableAt } from '#src/shared/api/remote-unreachable.ts';
import { RemoteControl, type RemoteRequest } from '#src/shared/model/remote-control.ts';
import { REMOTE_ANSWER_DEADLINE, type RemoteEndpoint } from '#src/shared/model/remote-endpoint.ts';

/**
 * The HTTP request for a request to Remote Control: its verb on the route below the server's address, with the body
 * as JSON where it has one.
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
 * where the server is out of reach or answers nothing in time.
 */
const sendThrough = (httpClient: HttpClient.HttpClient, endpoint: RemoteEndpoint) => {
  const unreachable = unreachableAt(endpoint.host, endpoint.httpPort);
  const origin = `http://${endpoint.host}:${endpoint.httpPort}`;

  return Effect.fn('HttpRemoteControl.send')(
    function* (request: RemoteRequest) {
      const outgoing = yield* httpRequest(origin, request);
      const response = yield* httpClient.execute(outgoing);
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
  );
};

/**
 * Remote Control over its HTTP server at the endpoint, through the HTTP client of the context: a browser's `fetch`
 * or Node's.
 */
const makeHttpRemoteControl = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const httpClient = yield* HttpClient.HttpClient;

  return RemoteControl.of({
    send: sendThrough(httpClient, endpoint),
  });
});

/**
 * Remote Control over its HTTP server at the endpoint (`STAGE_ENDPOINT` on this machine); it needs an
 * `HttpClient`, such as `FetchHttpClient.layer`.
 */
export const httpRemoteControlLayer = (endpoint: RemoteEndpoint) => {
  return Layer.effect(RemoteControl, makeHttpRemoteControl(endpoint));
};
