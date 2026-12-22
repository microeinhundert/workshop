import { NodeSocket, NodeSocketServer } from '@effect/platform-node';
import { Context, Effect, Function, Layer, Match, Schema, Scope, String } from 'effect';
import type { NetAddress } from 'effect/net';
import { Socket } from 'effect/socket';

import { webSocketRemoteControlLayer } from '#src/shared/api/web-socket-remote-control.ts';
import { RemoteControl } from '#src/shared/model/remote-control.ts';
import { STAGE_ENDPOINT } from '#src/shared/model/remote-endpoint.ts';

/**
 * A wrapped request as the stand-in server reads it.
 */
const decodeRequest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      MessageName: Schema.String,
      Parameters: Schema.Struct({
        Body: Schema.optionalKey(Schema.Json),
        RequestId: Schema.Int,
        URL: Schema.String,
        Verb: Schema.String,
      }),
    }),
  ),
);

/**
 * Writes an answer as Remote Control's WebSocket server sends it.
 */
const encodeAnswer = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      RequestId: Schema.Int,
      ResponseBody: Schema.Json,
      ResponseCode: Schema.Int,
    }),
  ),
);

/**
 * Answers a wrapped request as Remote Control does, echoing what it read: a `/remote/info` with an empty body, any
 * other route with its verb, route and body.
 */
const answerFor = Effect.fnUntraced(function* (text: string) {
  const request = yield* decodeRequest(text);
  const { Body, RequestId, URL, Verb } = request.Parameters;

  return yield* Match.value(URL).pipe(
    Match.when('/remote/info', () => {
      return encodeAnswer({
        RequestId,
        ResponseBody: null,
        ResponseCode: 404,
      });
    }),
    Match.orElse(() => {
      return encodeAnswer({
        RequestId,
        ResponseBody: {
          Body: Body ?? null,
          MessageName: request.MessageName,
          URL,
          Verb,
        },
        ResponseCode: 200,
      });
    }),
  );
});

/**
 * The answer to a wrapped request, whatever it asks, that a stage of an API version gives to `GetApi`.
 */
export const versionAnswerFor = Effect.fnUntraced(function* (text: string, version: number) {
  const { Parameters } = yield* decodeRequest(text);

  return yield* encodeAnswer({
    RequestId: Parameters.RequestId,
    ResponseBody: {
      ReturnValue: {
        Version: version,
        WebSocketMessages: [],
      },
    },
    ResponseCode: 200,
  });
});

/**
 * Runs a stand-in's handler on each message a connection receives, until it closes.
 */
export const eachMessage = Effect.fnUntraced(function* (socket: Socket.Socket, handle: (text: string, writer: Socket.Writer) => Effect.Effect<void, Schema.SchemaError | Socket.SocketError>) {
  const pull = yield* Socket.readerString(socket);
  const writer = yield* socket.writer;

  // A message that answers no request, as the server's events do, comes first.
  yield* writer.write('{"MessageName":"PresetFieldsChanged"}');

  /**
   * Handles the next messages the connection received.
   */
  const handleNext = Effect.gen(function* () {
    const texts = yield* pull;

    yield* Effect.forEach(
      texts,
      (text) => {
        return handle(text, writer);
      },
      {
        concurrency: 1,
      },
    );
  });

  return yield* Effect.forever(handleNext);
}, Effect.scoped);

/**
 * The port a stand-in server listens on.
 */
export const portOf = (address: NetAddress.SocketAddress) => {
  return Match.value(address).pipe(
    Match.tag('UnixPathAddress', Function.constant(0)),
    Match.orElse((inet) => {
      return inet.port;
    }),
  );
};

/**
 * A stand-in for Remote Control's WebSocket server on a free port of the loopback address, answering every request with
 * the frame `frameOf` makes of the answer's text and the request's id.
 */
const standInAnswering = Effect.fnUntraced(function* (frameOf: (answer: string, requestId: number) => string | Uint8Array) {
  const server = yield* NodeSocketServer.makeWebSocket({
    host: '127.0.0.1',
    port: 0,
  });

  /**
   * Answers one request in the frame `frameOf` makes.
   */
  const answer = Effect.fnUntraced(function* (text: string, writer: Socket.Writer) {
    const request = yield* decodeRequest(text);
    const answerText = yield* answerFor(text);

    yield* writer.write(frameOf(answerText, request.Parameters.RequestId));
  });

  yield* Effect.forkScoped(
    server.run((socket) => {
      return eachMessage(socket, answer);
    }),
  );

  return portOf(server.address);
});

/**
 * A stand-in for Remote Control's WebSocket server on a free port of the loopback address, answering every request in
 * a text frame.
 */
export const standInServer = standInAnswering(Function.identity);

/**
 * Encodes text as UTF-8, as Unreal's WebSocket server writes its answers.
 */
const UTF8 = new TextEncoder();

/**
 * The byte order mark Unreal may put before an answer's text.
 */
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * An answer as a binary frame, as Unreal sends every answer: the first request's alone, every later one's after a byte
 * order mark.
 */
const binaryFrame = (answer: string, requestId: number) => {
  if (requestId === 0) {
    return UTF8.encode(answer);
  }

  return UTF8.encode(String.concat(BYTE_ORDER_MARK, answer));
};

/**
 * A stand-in for Remote Control's WebSocket server that answers every request in a binary frame, every one but the
 * first after a byte order mark.
 */
export const binaryStandInServer = standInAnswering(binaryFrame);

/**
 * The services of the connection over WebSocket to the port, through the sockets the constructor makes: the requests
 * and the server's pushes.
 */
const servicesWith = (port: number, constructor: Layer.Layer<Socket.WebSocketConstructor>) => {
  return webSocketRemoteControlLayer({
    ...STAGE_ENDPOINT,
    webSocketPort: port,
  }).pipe(Layer.provide(constructor), Layer.build);
};

/**
 * The services of the connection over WebSocket to the port: the requests and the server's pushes.
 */
export const webSocketServicesTo = (port: number) => {
  return servicesWith(port, NodeSocket.layerWebSocketConstructor);
};

/**
 * The services of the connection over WebSocket to the port, built in the memo map for the scope, as an application
 * that builds its layers together does.
 */
export const webSocketServicesIn = Effect.fnUntraced(function* (port: number, memoMap: Layer.MemoMap) {
  const scope = yield* Scope.Scope;

  return yield* webSocketRemoteControlLayer({
    ...STAGE_ENDPOINT,
    webSocketPort: port,
  }).pipe(Layer.provide(NodeSocket.layerWebSocketConstructor), Layer.buildWithMemoMap(memoMap, scope));
});

/**
 * The connection over WebSocket to the port, through the sockets the constructor makes.
 */
const connectionWith = Effect.fnUntraced(function* (port: number, constructor: Layer.Layer<Socket.WebSocketConstructor>) {
  const services = yield* servicesWith(port, constructor);

  return Context.get(services, RemoteControl);
});

/**
 * The connection over WebSocket to the port.
 */
export const connectionTo = (port: number) => {
  return connectionWith(port, NodeSocket.layerWebSocketConstructor);
};

/**
 * A WebSocket whose connection opens but refuses to send, as a socket does once the operating system drops it.
 */
class RefusingWebSocket extends globalThis.WebSocket {
  /**
   * Refuses every message.
   */
  override send() {
    throw new Error('the socket refused to send');
  }
}

/**
 * The connection over a WebSocket that refuses to send, to the port.
 */
export const refusingConnectionTo = (port: number) => {
  return connectionWith(
    port,
    Layer.succeed(Socket.WebSocketConstructor, (url) => {
      return new RefusingWebSocket(url);
    }),
  );
};
