import { Context, Deferred, Duration, Effect, Function, HashMap, Layer, Number, Option, PubSub, Ref, Schema } from 'effect';
import { Socket } from 'effect/socket';

import { unreachableAt } from '#src/shared/api/remote-unreachable.ts';
import { WEB_SOCKET_SPAN } from '#src/shared/api/sentry-operations.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { StageStateFeed, stageStateFeedOf } from '#src/shared/api/stage-state-feed.ts';
import { versionCheckOf } from '#src/shared/api/stage-version.ts';
import type { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';
import { RemoteControlPushes } from '#src/shared/model/remote-control-pushes.ts';
import { RemoteControl, type RemoteRequest, type RemoteResponse } from '#src/shared/model/remote-control.ts';
import { REMOTE_ANSWER_DEADLINE, type RemoteEndpoint } from '#src/shared/model/remote-endpoint.ts';
import { type StageFunction, STORE_DRAWINGS_MESSAGE } from '#src/shared/model/stage-object.ts';

/**
 * The function whose call the stage takes over WebSocket as a message of its own.
 */
const STORE_DRAWINGS_FUNCTION: StageFunction = 'SetScreenDrawings';

/**
 * A request as Remote Control's WebSocket server takes it: an `http` message that wraps the route, the verb, the id the
 * answer comes back with and the body, or the stage's own message for the call that stores drawings, with the same
 * parameters and an answer of the same form.
 */
const WrappedRequest = Schema.fromJsonString(
  Schema.Struct({
    MessageName: Schema.Literals(['http', STORE_DRAWINGS_MESSAGE]),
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
 * A message to one of the server's own WebSocket routes, such as `stage.subscribe`, without parameters.
 */
const PostedMessage = Schema.fromJsonString(
  Schema.Struct({
    MessageName: Schema.String,
    Parameters: Schema.Struct({}),
  }),
);

/**
 * Writes a wrapped request as the text of a message; a JSON value always serialises, so a failure is a defect.
 */
const encodeRequest = Schema.encodeEffect(WrappedRequest);

/**
 * Writes a message to one of the server's own routes as its text.
 */
const encodePosted = Schema.encodeEffect(PostedMessage);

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
 * The open connection: the answers awaited, the next request's id, the messages the server pushed, the writer, and the
 * failure every request still waiting gets once the connection closes.
 */
interface Connection {
  readonly awaited: Ref.Ref<Awaited>;
  readonly closed: Deferred.Deferred<never, RemoteControlUnreachable>;
  readonly nextId: Ref.Ref<number>;
  readonly pushed: PubSub.PubSub<string>;
  readonly unreachable: (reason: string) => RemoteControlUnreachable;
  readonly writer: Socket.Writer;
}

/**
 * Settles the request a frame answers, if it answers one; any other frame is a message the server pushed on its own,
 * published to the subscribers of the moment.
 */
const settle = (connection: Connection, frame: Uint8Array) => {
  const text = FRAME_DECODER.decode(frame);

  return Option.match(decodeAnswer(text), {
    onNone: () => {
      return PubSub.publish(connection.pushed, text);
    },
    onSome: (answer) => {
      return settleWith(connection.awaited, answer);
    },
  });
};

/**
 * Reads the connection's frames until it closes, settling each answer, and then fails every request still waiting.
 */
const readAnswers = Effect.fnUntraced(
  function* (connection: Connection, pull: Effect.Effect<readonly Uint8Array[], Socket.SocketError>) {
    const frames = yield* pull;

    yield* Effect.forEach(
      frames,
      (frame) => {
        return settle(connection, frame);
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
 * Whether a body calls `SetScreenDrawings`.
 */
const callsStoreDrawings = Schema.is(
  Schema.Struct({
    functionName: Schema.Literal(STORE_DRAWINGS_FUNCTION),
  }),
);

/**
 * The name of the message that carries a request: the stage's own for the call that stores drawings, which the stage
 * refuses in any other, and `http` otherwise.
 */
const messageNameOf = ({ body }: RemoteRequest) => {
  if (Option.exists(body, callsStoreDrawings)) {
    return STORE_DRAWINGS_MESSAGE;
  }

  return 'http';
};

/**
 * A request as the text of a message that wraps it with its id.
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
      MessageName: messageNameOf(request),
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
  return Effect.fn('WebSocketRemoteControl.send', WEB_SOCKET_SPAN)(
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
    withOutcome,
  );
};

/**
 * Sends a message with its name to one of the server's own routes over the connection, waiting for no answer; on a
 * connection that closed it fails at once, so a finalizer that posts never waits on it.
 */
const postOver = (connection: Connection) => {
  return Effect.fn('WebSocketRemoteControl.post', WEB_SOCKET_SPAN)(function* (messageName: string) {
    yield* Effect.annotateCurrentSpan('stage.message', messageName);

    // A JSON value always serialises, so a failure is a defect.
    const message = yield* Effect.orDie(
      encodePosted({
        MessageName: messageName,
        Parameters: {},
      }),
    );

    const written = connection.writer.write(message).pipe(
      Effect.mapError((error) => {
        return connection.unreachable(`refused ${messageName}: ${error.reason._tag}`);
      }),
    );

    // A connection that closed refuses at once, for the reason it closed.
    yield* Effect.raceFirst(Deferred.await(connection.closed), written);
  }, withOutcome);
};

/**
 * The services of the open connection: its requests and answers, and the messages it pushes and posts.
 */
const servicesOf = (connection: Connection) => {
  return Context.make(
    RemoteControl,
    RemoteControl.of({
      send: sendOver(connection),
    }),
  ).pipe(
    Context.add(
      RemoteControlPushes,
      RemoteControlPushes.of({
        closed: Deferred.await(connection.closed),
        post: postOver(connection),
        subscribe: PubSub.subscribe(connection.pushed),
      }),
    ),
  );
};

/**
 * The services of a connection with the feed of the stage's state it owns, for the scope.
 */
const withStageStateFeed = Effect.fnUntraced(function* (services: Context.Context<RemoteControl | RemoteControlPushes>) {
  const versionCheck = yield* versionCheckOf(Context.get(services, RemoteControl));
  const stageStateFeed = yield* stageStateFeedOf(Context.get(services, RemoteControlPushes), versionCheck);

  return Context.add(services, StageStateFeed, stageStateFeed);
});

/**
 * One WebSocket to the endpoint that is never dialled again: once it closes, writing to it fails at once rather than
 * waiting for a reconnection (`Socket.makeWebSocket` reconnects, and has no option to stop it).
 */
const singleWebSocket = Effect.fnUntraced(function* (url: string) {
  const makeWebSocket = yield* Socket.WebSocketConstructor;

  return yield* Socket.fromWebSocket(
    Effect.acquireRelease(
      Effect.sync(() => {
        return makeWebSocket(url);
      }),
      (webSocket) => {
        return Effect.sync(() => {
          webSocket.close(1000);
        });
      },
    ),
    {
      disableReconnects: true,
      openTimeout: REMOTE_ANSWER_DEADLINE,
    },
  );
});

/**
 * Remote Control over its WebSocket server at the endpoint, on one connection opened when the layer is built and closed
 * with its scope: every request goes out as an `http` message with an id of its own, the call that stores drawings as
 * the stage's own message, and the reader settles each by the id its answer carries, so requests may be in flight
 * together; every other message the server sends is published to the connection's subscribers. When the scope closes,
 * every request and reader still waiting fails first, then the subscribers' messages end and the socket closes.
 */
const makeWebSocketRemoteControl = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const unreachable = unreachableAt(endpoint.host, endpoint.webSocketPort);
  const socket = yield* singleWebSocket(`ws://${endpoint.host}:${endpoint.webSocketPort}`);

  const pull = yield* Socket.readerBytes(socket).pipe(
    Effect.mapError((error) => {
      return unreachable(`could not be reached: ${error.reason._tag}`);
    }),
  );

  const connection: Connection = {
    awaited: yield* Ref.make<Awaited>(HashMap.empty()),
    closed: yield* Deferred.make<never, RemoteControlUnreachable>(),
    nextId: yield* Ref.make(0),
    pushed: yield* PubSub.unbounded<string>(),
    unreachable,
    writer: yield* socket.writer,
  };

  yield* Effect.addFinalizer(() => {
    return PubSub.shutdown(connection.pushed);
  });

  yield* readAnswers(connection, pull).pipe(
    Effect.catch((error) => {
      return Deferred.fail(connection.closed, unreachable(`closed the connection: ${error.reason._tag}`));
    }),
    Effect.forkScoped,
  );

  // Registered last, so it runs first: the reader is interrupted after it, and could no longer fail `closed` itself.
  yield* Effect.addFinalizer(() => {
    return Deferred.fail(connection.closed, unreachable('is no longer connected: the connection was released'));
  });

  // Built after the finalizers above, so its own close first; each connection owns its feed.
  return yield* withStageStateFeed(servicesOf(connection));
});

/**
 * Remote Control over its WebSocket server at the endpoint (`STAGE_ENDPOINT` on this machine), on one connection that
 * lasts as long as the layer and is never dialled again: its requests (`RemoteControl`), the messages it pushes
 * (`RemoteControlPushes`) and the stage's state the connection follows (`StageStateFeed`, which `stateChanges` reads).
 * It needs a `Socket.WebSocketConstructor`, such as `Socket.layerWebSocketConstructorGlobal` in a browser or Node.
 * Building it fails with `RemoteControlUnreachable` where nothing listens; once the connection closes, by the server or
 * with the layer, every request and state reader still running fails with `RemoteControlUnreachable`.
 */
export const webSocketRemoteControlLayer = (endpoint: RemoteEndpoint) => {
  return Layer.effectContext(makeWebSocketRemoteControl(endpoint));
};
