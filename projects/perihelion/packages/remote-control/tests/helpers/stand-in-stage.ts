import { NodeSocketServer } from '@effect/platform-node';
import { Array, Deferred, Effect, Ref, Schema } from 'effect';
import { Socket } from 'effect/socket';

import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { STATE_PUSH_WHOLE } from '#src/shared/model/stage-object.ts';
import { eachMessage, portOf, versionAnswerFor } from '#tests/helpers/stand-in-web-socket.ts';

/**
 * A message as the stand-in reads it: only its name.
 */
const decodeMessage = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      MessageName: Schema.String,
    }),
  ),
);

/**
 * Writes a push as JSON text.
 */
const encodePush = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Whether a push holds the whole state.
 */
const isWholePush = Schema.is(
  Schema.Struct({
    [STATE_PUSH_WHOLE]: Schema.Literal(true),
  }),
);

/**
 * Encodes text as UTF-8, as the stage writes its pushes into binary frames.
 */
const UTF8 = new TextEncoder();

/**
 * What the stand-in holds, as the stage's `FStateSubscriptions` does: the latest push of a whole state, the connections
 * subscribed to its pushes (a set, so a connection that sends `stage.subscribe` again gets the whole state again and
 * one `stage.unsubscribe` ends it), every connection that sent a message, the names of the messages received, and the
 * version of its API.
 */
interface StandInState {
  readonly connections: Ref.Ref<readonly Socket.Writer[]>;
  readonly received: Ref.Ref<readonly string[]>;
  readonly subscribers: Ref.Ref<readonly Socket.Writer[]>;
  readonly unsubscribed: Deferred.Deferred<void>;
  readonly version: number;
  readonly whole: Ref.Ref<Schema.Json>;
}

/**
 * Removes a connection from a set of connections, by identity.
 */
const withoutConnection = (writer: Socket.Writer) => {
  return (writers: readonly Socket.Writer[]) => {
    return Array.filter(writers, (other) => {
      return other !== writer;
    });
  };
};

/**
 * Adds a connection to a set of connections, once.
 */
const withConnection = (writer: Socket.Writer) => {
  return (writers: readonly Socket.Writer[]) => {
    return Array.append(withoutConnection(writer)(writers), writer);
  };
};

/**
 * Sends a push to one connection in a binary frame, as the stage does.
 */
const send = Effect.fnUntraced(function* (push: Schema.Json, writer: Socket.Writer) {
  const text = yield* encodePush(push);

  yield* writer.write(UTF8.encode(text));
});

/**
 * Records the name of a message to the stage's own routes and does what the stage does for it: `stage.subscribe` adds
 * its connection and sends it the latest whole push, `stage.unsubscribe` removes it.
 */
const receive = Effect.fnUntraced(function* (state: StandInState, messageName: string, writer: Socket.Writer) {
  yield* Ref.update(state.received, Array.append(messageName));

  if (messageName === 'stage.subscribe') {
    const whole = yield* Ref.get(state.whole);

    yield* Ref.update(state.subscribers, withConnection(writer));
    yield* send(whole, writer);
  }

  if (messageName === 'stage.unsubscribe') {
    yield* Ref.update(state.subscribers, withoutConnection(writer));
    yield* Deferred.succeed(state.unsubscribed, undefined);
  }
});

/**
 * Handles a message: one to the stage's own routes as {@link receive} does, and a wrapped request, which a client sends
 * here only to ask for the version of the API, with that version, unrecorded.
 */
const handleWith = (state: StandInState) => {
  return Effect.fnUntraced(function* (text: string, writer: Socket.Writer) {
    const { MessageName } = yield* decodeMessage(text);

    yield* Ref.update(state.connections, withConnection(writer));

    if (MessageName !== 'http') {
      return yield* receive(state, MessageName, writer);
    }

    const answer = yield* versionAnswerFor(text, state.version);

    yield* writer.write(UTF8.encode(answer));
  });
};

/**
 * Sends a push to every subscribed connection, as the stage does once its state changed. One of a whole state is what a
 * connection that subscribes later gets.
 */
const publishWith = (state: StandInState) => {
  return Effect.fnUntraced(function* (push: Schema.Json) {
    if (isWholePush(push)) {
      yield* Ref.set(state.whole, push);
    }

    const subscribers = yield* Ref.get(state.subscribers);

    yield* Effect.forEach(
      subscribers,
      (writer) => {
        return send(push, writer);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
};

/**
 * Closes every connection from the server's side, as a stage that stops does.
 */
const closeAllWith = (state: StandInState) => {
  return Effect.flatMap(Ref.get(state.connections), (writers) => {
    return Effect.forEach(
      writers,
      (writer) => {
        return writer.write(new Socket.CloseEvent(1001, 'the stage stopped'));
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
};

/**
 * A stand-in for the stage's state routes on Remote Control's WebSocket server, on a free port of the loopback address,
 * that pushes as the stage does: the latest whole state at once to a connection that sends `stage.subscribe`, and each
 * push `publish` makes to every subscribed connection until it sends `stage.unsubscribe`. `close` closes every
 * connection from the server's side; `received` gives the names of the messages received, `unsubscribed` waits for the
 * first `stage.unsubscribe`.
 *
 * It speaks the client's version of the API where none is given.
 */
export const stageStandIn = Effect.fnUntraced(function* (firstPush: Schema.Json, version: number = STAGE_API_VERSION) {
  const server = yield* NodeSocketServer.makeWebSocket({
    host: '127.0.0.1',
    port: 0,
  });

  const state: StandInState = {
    connections: yield* Ref.make<readonly Socket.Writer[]>([]),
    received: yield* Ref.make<readonly string[]>([]),
    subscribers: yield* Ref.make<readonly Socket.Writer[]>([]),
    unsubscribed: yield* Deferred.make<void>(),
    version,
    whole: yield* Ref.make(firstPush),
  };

  const handle = handleWith(state);

  yield* Effect.forkScoped(
    server.run((socket) => {
      return eachMessage(socket, handle);
    }),
  );

  return {
    close: closeAllWith(state),
    port: portOf(server.address),
    publish: publishWith(state),
    received: Ref.get(state.received),
    unsubscribed: Deferred.await(state.unsubscribed),
  };
});
