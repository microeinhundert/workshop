import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Duration, Effect, Function, Match, Ref, Schedule, Schema, Struct } from 'effect';
import { Socket, type SocketServer } from 'effect/socket';

import { commandFields, type StateCommand } from '#tests/helpers/playback/stand-in-commands.ts';
import { openingFields, openingLeft } from '#tests/helpers/playback/stand-in-opening.ts';

/**
 * What a client sends that the stand-in reads: the name of a message, and
 * of a wrapped request its id and the function it calls with its command.
 */
const Message = Schema.fromJsonString(
  Schema.Struct({
    MessageName: Schema.String,
    Parameters: Schema.Struct({
      Body: Schema.optionalKey(
        Schema.Struct({
          functionName: Schema.optionalKey(Schema.String),
          parameters: Schema.optionalKey(
            Schema.Struct({
              Command: Schema.optionalKey(Schema.JsonObject),
            }),
          ),
        }),
      ),
      RequestId: Schema.optionalKey(Schema.Int),
    }),
  }),
);

/**
 * Reads a client's message.
 */
const decodeMessage = Schema.decodeEffect(Message);

/**
 * Writes an answer or a push as text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The part of a quoted push that holds the state.
 */
const decodeQuotedPush = Schema.decodeUnknownEffect(
  Schema.Struct({
    State: Schema.JsonObject,
  }),
);

/**
 * What the transport's own fields hold, which the stand-in moves on as the Show plays.
 */
const decodeTransport = Schema.decodeUnknownEffect(
  Schema.Struct({
    bIsPlaying: Schema.Boolean,
    Rate: Schema.Finite,
    Seconds: Schema.Finite,
  }),
);

/**
 * How long the stage waits between two pushes at least.
 */
const PUSH_INTERVAL = Duration.millis(100);

/**
 * What a stand-in stage holds: every connection, those that subscribed, its state by the fields on the wire, whether
 * its connections break as a Show is started, whether its Show still waits to play by itself, what notes how a Show was
 * started, which no state tells, and the version of the API it names.
 */
interface StandInState {
  readonly connections: Ref.Ref<readonly Socket.Writer[]>;
  readonly isDropping: boolean;
  readonly isWaiting: Ref.Ref<boolean>;
  readonly noteStart: (command: string) => Effect.Effect<void>;
  readonly state: Ref.Ref<Schema.JsonObject>;
  readonly subscribers: Ref.Ref<readonly Socket.Writer[]>;
  readonly version: number;
}

/**
 * A stage as it starts: held on its opening moment until the warning of the flashes is answered, playing at twice the
 * Score's speed after it, so that a command which changes the rate is seen.
 */
export const standInState = Effect.fnUntraced(function* ({ isDropping, noteStart, version }: Pick<StandInState, 'isDropping' | 'noteStart' | 'version'>) {
  const session = yield* sessionQuotes;
  const { State } = yield* decodeQuotedPush(session.statePush);

  const state: StandInState = {
    connections: yield* Ref.make<readonly Socket.Writer[]>([]),
    isDropping,
    isWaiting: yield* Ref.make(true),
    noteStart,
    state: yield* Ref.make<Schema.JsonObject>(
      Struct.assign(State, {
        bIsFlashWarningGiven: false,
        bIsPlaying: false,
        Rate: 2,
        Seconds: 2.5,
      }),
    ),
    subscribers: yield* Ref.make<readonly Socket.Writer[]>([]),
    version,
  };

  return state;
});

/**
 * Sends a push of the state to connections; one that has closed gets nothing.
 */
const push = Effect.fnUntraced(function* (writers: readonly Socket.Writer[], extent: string, fields: Schema.JsonObject) {
  const text = yield* encodeJson({
    Extent: extent,
    State: fields,
    Type: 'StageStateChanged',
  });

  yield* Effect.forEach(
    writers,
    (writer) => {
      return Effect.ignore(writer.write(text));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Changes fields of the state and pushes them to every subscriber.
 */
const change = Effect.fnUntraced(function* (stage: StandInState, fields: Schema.JsonObject) {
  yield* Ref.update(stage.state, Struct.assign(fields));
  const subscribers = yield* Ref.get(stage.subscribers);

  yield* push(subscribers, 'Changes', fields);
});

/**
 * Carries out a command that changes the state, and notes how a Show is started. The first one of them ends the wait of
 * the Show, which only an answer to the warning lets play by itself.
 */
const carriedOut = Effect.fnUntraced(function* (stage: StandInState, { command, functionName }: Pick<StateCommand, 'command' | 'functionName'>) {
  const isWaiting = yield* Ref.getAndSet(stage.isWaiting, false);
  const state = yield* Ref.get(stage.state);

  const fields = yield* commandFields({
    command,
    functionName,
    isWaiting,
    state,
  });

  if (functionName === 'StartShow') {
    const text = yield* encodeJson(command);

    yield* stage.noteStart(text);
  }

  yield* change(stage, fields);

  return {};
});

/**
 * Closes every connection from the server's side while the process runs on, which the stand-in does for `NextAct`.
 */
const dropConnections = Effect.fnUntraced(function* (stage: StandInState) {
  const writers = yield* Ref.getAndSet(stage.connections, []);

  yield* Ref.set(stage.subscribers, []);

  yield* Effect.forEach(
    writers,
    (writer) => {
      return Effect.ignore(writer.write(new Socket.CloseEvent(1001, 'dropped')));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return {};
});

/**
 * Takes a command that changes the state. Where the connections break as a Show
 * is started, the Show starts all the same, and nobody is left to be answered.
 */
const commandTaken = Effect.fnUntraced(function* (stage: StandInState, taken: Pick<StateCommand, 'command' | 'functionName'>) {
  if (stage.isDropping && taken.functionName === 'StartShow') {
    yield* dropConnections(stage);
  }

  return yield* carriedOut(stage, taken);
});

/**
 * What `GetState` answers.
 */
const reportedState = (stage: StandInState) => {
  return Effect.map(Ref.get(stage.state), (state) => {
    return {
      ReturnValue: state,
    };
  });
};

/**
 * What a function of the stage actor answers, once it has done what the stage does for it.
 */
const called = (stage: StandInState, functionName: string, command: Schema.JsonObject) => {
  return Match.value(functionName).pipe(
    Match.when('GetApi', () => {
      return Effect.succeed({
        ReturnValue: {
          Version: stage.version,
          WebSocketMessages: [],
        },
      });
    }),
    Match.when('GetState', () => {
      return reportedState(stage);
    }),
    Match.whenOr('SetFlashes', 'SetTransport', 'SkipOpening', 'StartShow', (named) => {
      return commandTaken(stage, {
        command,
        functionName: named,
      });
    }),
    Match.when('NextAct', () => {
      return dropConnections(stage);
    }),
    Match.orElse(() => {
      return Effect.succeed({
        ControlSource: 'Playback',
      });
    }),
  );
};

/**
 * Subscribes a connection, which gets the whole state at once.
 */
const subscribed = Effect.fnUntraced(function* (stage: StandInState, writer: Socket.Writer) {
  const state = yield* Ref.get(stage.state);

  yield* Ref.update(stage.subscribers, Array.append(writer));
  yield* push([writer], 'Whole', state);
});

/**
 * Answers a wrapped request under its id.
 */
const answered = Effect.fnUntraced(function* (stage: StandInState, writer: Socket.Writer, Parameters: (typeof Message.Type)['Parameters']) {
  const body = yield* called(stage, Parameters.Body?.functionName ?? '', Parameters.Body?.parameters?.Command ?? {});

  const answer = yield* encodeJson({
    RequestId: Parameters.RequestId ?? 0,
    ResponseBody: body,
    ResponseCode: 200,
  });

  yield* Effect.ignore(writer.write(answer));
});

/**
 * Does what the stage does for a message.
 */
const received = Effect.fnUntraced(function* (stage: StandInState, writer: Socket.Writer, text: string) {
  const { MessageName, Parameters } = yield* decodeMessage(text);

  yield* Match.value(MessageName).pipe(
    Match.when('http', () => {
      return answered(stage, writer, Parameters);
    }),
    Match.when('stage.subscribe', () => {
      return subscribed(stage, writer);
    }),
    Match.orElse(Function.constant(Effect.void)),
  );
});

/**
 * Reads the messages of one connection until it closes.
 */
const connected = (stage: StandInState) => {
  return Effect.fnUntraced(function* (socket: Socket.Socket) {
    const pull = yield* Socket.readerString(socket);
    const writer = yield* socket.writer;

    yield* Ref.update(stage.connections, Array.append(writer));

    const next = Effect.flatMap(pull, (texts) => {
      return Effect.forEach(
        texts,
        (text) => {
          return received(stage, writer, text);
        },
        {
          concurrency: 1,
          discard: true,
        },
      );
    });

    return yield* Effect.forever(next);
  }, Effect.scoped);
};

/**
 * Moves the Show on by one push where it plays, or the Opening before it, which runs in real time whatever the rate.
 */
const tick = Effect.fnUntraced(function* (stage: StandInState) {
  const state = yield* Ref.get(stage.state);
  const { bIsPlaying, Rate, Seconds } = yield* decodeTransport(state);
  const left = yield* openingLeft(state);

  if (!bIsPlaying) {
    return;
  }

  if (left > 0) {
    return yield* change(stage, openingFields(left - Duration.toSeconds(PUSH_INTERVAL)));
  }

  yield* change(stage, {
    Seconds: Seconds + Rate * Duration.toSeconds(PUSH_INTERVAL),
  });
});

/**
 * Serves a stand-in for the Stage's Remote Control over a WebSocket server: the version of its API, its state whole and
 * pushed as it changes, and the commands the Launcher sends, which change that state as the Stage's do. The
 * package's own `stageStandIn` answers every request with the version alone and picks a port nobody can know before.
 */
export const servedStage = (stage: StandInState, server: SocketServer.SocketServer['Service']) => {
  return Effect.raceFirst(server.run(connected(stage)), Effect.repeat(tick(stage), Schedule.spaced(PUSH_INTERVAL)));
};
