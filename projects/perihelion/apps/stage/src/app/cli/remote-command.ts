import { provideBuilt } from '@microeinhundert/effect-kit';
import {
  ControlSource,
  httpRemoteControlLayer,
  type PropertyAddress,
  type PropertyWrite,
  type RemoteAnswerUnreadable,
  type RemoteCallRefused,
  type RemoteCommandInvalid,
  type RemoteControlUnreachable,
  type RemoteEndpoint,
  ShowSeconds,
  StageEndpoint,
  StageRemote,
  StageState,
  StageView,
  type ViewCommand,
  webSocketRemoteControlLayer,
} from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Layer, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';
import { FetchHttpClient } from 'effect/http';
import { Socket } from 'effect/socket';

import { RemoteRequestFailed } from '#src/shared/model/stage-failures.ts';

/**
 * Writes the stage's state as one line of JSON.
 */
const encodeState = Schema.encodeEffect(Schema.fromJsonString(StageState));

/**
 * Writes a JSON value as one line.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The flag every subcommand takes that picks the connection it goes over.
 */
const webSocketFlag = Flag.Boolean('websocket').pipe(Flag.withDefault(false), Flag.withDescription('Go over the WebSocket server on 30020 instead of HTTP on 30010'));

/**
 * What every subcommand is given: whether it goes over WebSocket.
 */
interface ConnectionFlags {
  readonly webSocket: boolean;
}

/**
 * A failure of the stage's client: nothing listened, a refusal, an unreadable answer or a command the stage cannot
 * take.
 */
type ClientFailure = RemoteAnswerUnreadable | RemoteCallRefused | RemoteCommandInvalid | RemoteControlUnreachable;

/**
 * The connection `--websocket` picks to the endpoint, HTTP or WebSocket.
 */
const connectionTo = (endpoint: RemoteEndpoint, webSocket: boolean) => {
  if (webSocket) {
    return webSocketRemoteControlLayer(endpoint).pipe(Layer.provide(Socket.layerWebSocketConstructorGlobal));
  }

  return httpRemoteControlLayer(endpoint).pipe(Layer.provide(FetchHttpClient.layer));
};

/**
 * The stage remote over the connection `--websocket` picks, to the endpoint of {@link StageEndpoint}.
 */
const stageRemoteOver = (webSocket: boolean) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const stageEndpoint = yield* StageEndpoint;

      return StageRemote.layerNoDeps.pipe(Layer.provide(connectionTo(stageEndpoint, webSocket)));
    }),
  );
};

/**
 * The failure the command line prints for a failure of the client, with the client's message.
 */
const requestFailed = (failure: ClientFailure) => {
  return RemoteRequestFailed.make({
    message: failure.message,
  });
};

/**
 * Runs an operation of the stage remote over the connection `--websocket` picks, a failure of the client turned into
 * `RemoteRequestFailed`, whose message the command line prints.
 */
const onStage = <Value>(webSocket: boolean, operation: (stageRemote: StageRemote['Service']) => Effect.Effect<Value, ClientFailure>) => {
  return StageRemote.use(operation).pipe(provideBuilt(stageRemoteOver(webSocket)), Effect.mapError(requestFailed));
};

/**
 * Prints the routes Remote Control serves, one `<verb> <path>` a line.
 */
const info = Effect.fn('info')(function* ({ webSocket }: ConnectionFlags) {
  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.info;
  });

  yield* Effect.forEach(
    answer.routes,
    (route) => {
      return Console.log(`${route.verb} ${route.path}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `remote info`: prints the routes Remote Control serves.
 */
const infoCommand = Command.make(
  'info',
  {
    webSocket: webSocketFlag,
  },
  info,
).pipe(Command.withDescription('Print the routes the running stage’s Remote Control serves'));

/**
 * Prints the stage's state as one line of JSON.
 */
const getState = Effect.fn('getState')(function* ({ webSocket }: ConnectionFlags) {
  const state = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.state;
  });

  const line = yield* encodeState(state).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-state`: prints the stage's state as JSON.
 */
const getStateCommand = Command.make(
  'get-state',
  {
    webSocket: webSocketFlag,
  },
  getState,
).pipe(Command.withDescription('Print the stage’s state as JSON: its moment, beat and Act, whether it plays, what has control and its View'));

/**
 * Jumps the stage to the next Act.
 */
const cue = Effect.fn('cue')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.cue;
  });
  yield* Console.log('cued the next Act');
});

/**
 * `remote cue`: jumps the stage to the next Act.
 */
const cueCommand = Command.make(
  'cue',
  {
    webSocket: webSocketFlag,
  },
  cue,
).pipe(Command.withDescription('Jump to the next Act, as the original’s Cue button does'));

/**
 * Shows the stage from a View, turned, tilted and zoomed.
 */
const setView = Effect.fn('setView')(function* ({ webSocket, ...view }: ConnectionFlags & ViewCommand) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setView(view);
  });
  yield* Console.log(`showing ${view.view}`);
});

/**
 * `remote set-view`: shows the stage from a View, turned, tilted and zoomed.
 */
const setViewCommand = Command.make(
  'set-view',
  {
    pitch: Flag.Finite('pitch').pipe(Flag.withDefault(0), Flag.withDescription('Tilt added to the View, in radians')),
    view: Flag.Literals('view', StageView.literals).pipe(Flag.withDescription('The View to watch from')),
    webSocket: webSocketFlag,
    yaw: Flag.Finite('yaw').pipe(Flag.withDefault(0), Flag.withDescription('Turn added to the View, in radians')),
    zoom: Flag.Finite('zoom').pipe(Flag.withDefault(1), Flag.withDescription('The zoom, 1 to 7')),
  },
  setView,
).pipe(Command.withDescription('Show the stage from a View'));

/**
 * What `set-transport` is given: the moment, whether the Show plays on from it, and how fast.
 */
interface TransportFlags extends ConnectionFlags {
  readonly playing: boolean;
  readonly rate: number;
  readonly time: number;
}

/**
 * Moves the Show to a moment of the Score, held or playing.
 */
const setTransport = Effect.fn('setTransport')(function* ({ playing, rate, time, webSocket }: TransportFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setTransport({
      isPlaying: playing,
      rate,
      seconds: time,
    });
  });
  yield* Console.log(`moved to ${time} s`);
});

/**
 * `remote set-transport`: moves the Show to a moment, playing or held.
 */
const setTransportCommand = Command.make(
  'set-transport',
  {
    playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Play on from the moment instead of holding it')),
    rate: Flag.Finite('rate').pipe(Flag.withDefault(1), Flag.withDescription('How fast it plays, 1 for real time')),
    time: Flag.Finite('time').pipe(Flag.withSchema(ShowSeconds), Flag.withMetavar('seconds'), Flag.withDescription('The moment of the Score, 0 to 90 seconds')),
    webSocket: webSocketFlag,
  },
  setTransport,
).pipe(Command.withDescription('Move the Show to a moment of the Score, held unless --playing'));

/**
 * What `set-control` is given: what plays the Show.
 */
interface ControlFlags extends ConnectionFlags {
  readonly source: ControlSource;
}

/**
 * Gives control of the Show to the Score or to Remote Control.
 */
const setControl = Effect.fn('setControl')(function* ({ source, webSocket }: ControlFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setControl({
      source,
    });
  });
  yield* Console.log(`control: ${source}`);
});

/**
 * `remote set-control`: gives control of the Show to the Score or to Remote Control.
 */
const setControlCommand = Command.make(
  'set-control',
  {
    source: Flag.Literals('source', ControlSource.literals).pipe(Flag.withDescription('What plays the Show')),
    webSocket: webSocketFlag,
  },
  setControl,
).pipe(Command.withDescription('Give control of the Show to the Score or to Remote Control'));

/**
 * The flags that name a property of an object.
 */
const PROPERTY_FLAGS = {
  objectPath: Flag.String('object').pipe(Flag.withDescription('The object path, such as /Game/Maps/Stage.Stage:PersistentLevel.SpotCentre.LightComponent0')),
  propertyName: Flag.String('property').pipe(Flag.withDescription('The property’s C++ name, such as Intensity')),
  webSocket: webSocketFlag,
};

/**
 * Prints a property of any object as one line of JSON.
 */
const getProperty = Effect.fn('getProperty')(function* ({ webSocket, ...address }: ConnectionFlags & PropertyAddress) {
  const value = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.readProperty(address);
  });

  const line = yield* encodeJson(value).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-property`: prints a property of any object as JSON.
 */
const getPropertyCommand = Command.make('get-property', PROPERTY_FLAGS, getProperty).pipe(Command.withDescription('Print a property of any object as JSON'));

/**
 * Writes a property of any object.
 */
const setProperty = Effect.fn('setProperty')(function* ({ webSocket, ...write }: ConnectionFlags & PropertyWrite) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.writeProperty(write);
  });
  yield* Console.log(`wrote ${write.objectPath}.${write.propertyName}`);
});

/**
 * `remote set-property`: writes a property of any object.
 */
const setPropertyCommand = Command.make(
  'set-property',
  {
    ...PROPERTY_FLAGS,
    value: Flag.String('value').pipe(Flag.withSchema(Schema.fromJsonString(Schema.Json)), Flag.withMetavar('json'), Flag.withDescription('The value as JSON')),
  },
  setProperty,
).pipe(Command.withDescription('Write a property of any object'));

/**
 * `remote`: changes and reads the running stage over Remote Control, in the original's metres and axes.
 */
export const remoteCommand = Command.make('remote').pipe(
  Command.withSubcommands([infoCommand, getStateCommand, cueCommand, setViewCommand, setTransportCommand, setControlCommand, getPropertyCommand, setPropertyCommand]),
  Command.withDescription('Change and read the running stage (npm run unreal:game) over Remote Control'),
);
