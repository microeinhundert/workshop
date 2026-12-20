import { Deferred, Duration, Effect, Function, HashMap, Layer, Number, Option, Ref, Schema } from 'effect';
import { Socket } from 'effect/socket';

import { unreachableAt } from '#src/shared/api/remote-unreachable.ts';
import type { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControl, type RemoteRequest, type RemoteResponse } from '#src/shared/model/remote-control.ts';
import { REMOTE_ANSWER_DEADLINE, type RemoteEndpoint } from '#src/shared/model/remote-endpoint.ts';

/**
 * A request as Remote Control's WebSocket server takes it: an `http` message that wraps the route, the verb, the id the
 * answer comes back with and the body.
 */
const WrappedRequest = Schema.fromJsonString(
  Schema.Struct({
    MessageName: Schema.Literal('http'),
    Parameters: Schema.Struct({
      Body: Schema.optionalKey(Schema.Json),
      RequestId: Schema.Int,
      URL: Schema.String,
      Verb: Schema.String,
    }),
  }),
);

/**
 * An answer of Remote Control's WebSocket server to a wrapped request: the request's id, the status and the body,
 * `null` or left out where it is empty.
 */
const WrappedAnswer = Schema.fromJsonString(
  Schema.Struct({
    RequestId: Schema.Int,
    ResponseBody: Schema.optionalKey(Schema.NullOr(Schema.Json)),
    ResponseCode: Schema.Int,
  }),
);

/**
 * Writes a wrapped request as the text of a message; a JSON value always serialises, so a failure is a defect.
 */
const encodeRequest = Schema.encodeEffect(WrappedRequest);

/**
 * Reads a message as an answer to a wrapped request, none for any other message the server sends.
 */
const decodeAnswer = Schema.decodeOption(WrappedAnswer);

/**
 * The answers still awaited, by the id of their request.
 */
type Awaited = HashMap.HashMap<number, Deferred.Deferred<RemoteResponse>>;

/**
 * The answer a message carries to the request with its id.
 */
const settleWith = Effect.fnUntraced(function* (awaited: Ref.Ref<Awaited>, answer: typeof WrappedAnswer.Type) {
  const waiting = yield* Ref.modify(awaited, (requests) => {
    return [HashMap.get(requests, answer.RequestId), HashMap.remove(requests, answer.RequestId)];
  });

  yield* Option.match(waiting, {
    onNone: Function.constant(Effect.void),
    onSome: (deferred) => {
      return Deferred.succeed(deferred, {
        body: Option.fromNullishOr(answer.ResponseBody),
        status: answer.ResponseCode,
      });
    },
  });
});

/**
 * Decodes one frame as UTF-8 on its own, dropping a byte order mark before its text: Unreal sends every answer as a
 * binary frame, and a streaming decoder across frames would keep a mark that is not the stream's first.
 */
const FRAME_DECODER = new TextDecoder('utf-8');

/**
 * Settles the request a frame answers, if it answers one still awaited; any other frame is passed over.
 */
const settle = (awaited: Ref.Ref<Awaited>, frame: Uint8Array) => {
  return Option.match(decodeAnswer(FRAME_DECODER.decode(frame)), {
    onNone: Function.constant(Effect.void),
    onSome: (answer) => {
      return settleWith(awaited, answer);
    },
  });
};

/**
 * The open connection: the answers awaited, the next request's id, the writer, and the failure every request still
 * waiting gets once the connection closes.
 */
interface Connection {
  readonly awaited: Ref.Ref<Awaited>;
  readonly closed: Deferred.Deferred<never, RemoteControlUnreachable>;
  readonly nextId: Ref.Ref<number>;
  readonly unreachable: (reason: string) => RemoteControlUnreachable;
  readonly writer: Socket.Writer;
}

/**
 * Reads the connection's frames until it closes, settling each answer, and then fails every request still waiting.
 */
const readAnswers = Effect.fnUntraced(
  function* (connection: Connection, pull: Effect.Effect<readonly Uint8Array[], Socket.SocketError>) {
    const frames = yield* pull;

    yield* Effect.forEach(
      frames,
      (frame) => {
        return settle(connection.awaited, frame);
      },
      {
        concurrency: 1,
      },
    );
  },
  (reading) => {
    return Effect.forever(reading);
  },
);

/**
 * A request as the text of an `http` message with its id.
 */
const wrappedRequest = (request: RemoteRequest, requestId: number) => {
  const body = Option.match(request.body, {
    onNone: Function.constant({}),
    onSome: (value) => {
      return {
        Body: value,
      };
    },
  });

  // A JSON value always serialises, so a failure is a defect.
  return Effect.orDie(
    encodeRequest({
      MessageName: 'http',
      Parameters: {
        ...body,
        RequestId: requestId,
        URL: request.route,
        Verb: request.verb,
      },
    }),
  );
};

/**
 * Awaits the answer to the request with the id for the scope: the reader settles it while the scope lasts, and the
 * entry goes once the scope closes, however the request ends (answered, refused, timed out or interrupted).
 */
const awaitingAnswer = (connection: Connection, requestId: number, answer: Deferred.Deferred<RemoteResponse>) => {
  return Effect.acquireRelease(Ref.update(connection.awaited, HashMap.set(requestId, answer)), () => {
    return Ref.update(connection.awaited, HashMap.remove(requestId));
  });
};

/**
 * Sends a request over the connection and waits for the answer that carries its id, or for the connection to close.
 */
const sendOver = (connection: Connection) => {
  return Effect.fn('WebSocketRemoteControl.send')(
    function* (request: RemoteRequest) {
      const requestId = yield* Ref.getAndUpdate(connection.nextId, Number.increment);
      const answer = yield* Deferred.make<RemoteResponse>();
      const message = yield* wrappedRequest(request, requestId);

      yield* awaitingAnswer(connection, requestId, answer);

      yield* connection.writer.write(message).pipe(
        Effect.mapError((error) => {
          return connection.unreachable(`refused the request: ${error.reason._tag}`);
        }),
      );

      return yield* Effect.raceFirst(Deferred.await(answer), Deferred.await(connection.closed));
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: REMOTE_ANSWER_DEADLINE,
      orElse: () => {
        return Effect.fail(connection.unreachable(`gave no answer within ${Duration.format(REMOTE_ANSWER_DEADLINE)}`));
      },
    }),
  );
};

/**
 * Remote Control over its WebSocket server at the endpoint, on one connection opened when the layer is built and closed
 * with its scope: every request goes out as an `http` message with an id of its own, and the reader settles each by the
 * id its answer carries, so requests may be in flight together.
 */
const makeWebSocketRemoteControl = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const unreachable = unreachableAt(endpoint.host, endpoint.webSocketPort);

  const socket = yield* Socket.makeWebSocket(`ws://${endpoint.host}:${endpoint.webSocketPort}`, {
    openTimeout: REMOTE_ANSWER_DEADLINE,
  });

  const pull = yield* Socket.readerBytes(socket).pipe(
    Effect.mapError((error) => {
      return unreachable(`could not be reached: ${error.reason._tag}`);
    }),
  );

  const connection: Connection = {
    awaited: yield* Ref.make<Awaited>(HashMap.empty()),
    closed: yield* Deferred.make<never, RemoteControlUnreachable>(),
    nextId: yield* Ref.make(0),
    unreachable,
    writer: yield* socket.writer,
  };

  yield* readAnswers(connection, pull).pipe(
    Effect.catch((error) => {
      return Deferred.fail(connection.closed, unreachable(`closed the connection: ${error.reason._tag}`));
    }),
    Effect.forkScoped,
  );

  return RemoteControl.of({
    send: sendOver(connection),
  });
});

/**
 * Remote Control over its WebSocket server at the endpoint (`STAGE_ENDPOINT` on this machine), on one connection that
 * lasts as long as the layer; it needs a `Socket.WebSocketConstructor`, such as
 * `Socket.layerWebSocketConstructorGlobal` in a browser or Node. Building it fails with `RemoteControlUnreachable`
 * where nothing listens.
 */
export const webSocketRemoteControlLayer = (endpoint: RemoteEndpoint) => {
  return Layer.effect(RemoteControl, makeWebSocketRemoteControl(endpoint));
};
