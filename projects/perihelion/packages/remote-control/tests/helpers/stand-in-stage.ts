import { NodeSocketServer } from '@effect/platform-node';
import { Array, Deferred, Effect, Ref, Schema } from 'effect';
import { Socket } from 'effect/socket';

import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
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
 * Encodes text as UTF-8, as the stage writes its pushes into binary frames.
 */
const UTF8 = new TextEncoder();

/**
 * What the stand-in holds, as the stage's `FStateSubscriptions` does: the latest push, the connections subscribed to it
 * (a set, so a second `stage.subscribe` of one connection changes nothing and one `stage.unsubscribe` ends it), every
 * connection that sent a message, the names of the messages received, and the version of its API.
 */
interface StandInState {
  readonly connections: Ref.Ref<readonly Socket.Writer[]>;
  readonly latest: Ref.Ref<Schema.Json>;
  readonly received: Ref.Ref<readonly string[]>;
  readonly subscribers: Ref.Ref<readonly Socket.Writer[]>;
  readonly unsubscribed: Deferred.Deferred<void>;
  readonly version: number;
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
 * Sends the latest push to one connection in a binary frame, as the stage does.
 */
const sendLatest = Effect.fnUntraced(function* (state: StandInState, writer: Socket.Writer) {
  const latest = yield* Ref.get(state.latest);
  const text = yield* encodePush(latest);

  yield* writer.write(UTF8.encode(text));
});

/**
 * Records the name of a message to the stage's own routes and does what the stage does for it: `stage.subscribe` adds
 * its connection and sends it the latest push, `stage.unsubscribe` removes it.
 */
const receive = Effect.fnUntraced(function* (state: StandInState, messageName: string, writer: Socket.Writer) {
  yield* Ref.update(state.received, Array.append(messageName));

  if (messageName === 'stage.subscribe') {
    yield* Ref.update(state.subscribers, withConnection(writer));
    yield* sendLatest(state, writer);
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
 * Makes a push the latest and sends it to every subscribed connection, as the stage does once its state changed.
 */
const publishWith = (state: StandInState) => {
  return Effect.fnUntraced(function* (push: Schema.Json) {
    yield* Ref.set(state.latest, push);

    const subscribers = yield* Ref.get(state.subscribers);

    yield* Effect.forEach(
      subscribers,
      (writer) => {
        return sendLatest(state, writer);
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
 * that pushes as the stage does: the latest push at once to a connection that sends `stage.subscribe`, and each push
 * `publish` makes to every subscribed connection until it sends `stage.unsubscribe`. `close` closes every connection
 * from the server's side; `received` gives the names of the messages received, `unsubscribed` waits for the first
 * `stage.unsubscribe`.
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
    latest: yield* Ref.make(firstPush),
    received: yield* Ref.make<readonly string[]>([]),
    subscribers: yield* Ref.make<readonly Socket.Writer[]>([]),
    unsubscribed: yield* Deferred.make<void>(),
    version,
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
