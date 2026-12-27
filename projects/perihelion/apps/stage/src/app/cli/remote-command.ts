import { Degrees, PitchDegrees, ProgrammerChannel, Rate, StageApi, StageView, TransportSeconds, type ViewCommand, ViewZoom } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Function, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { colourPresetCommands } from '#src/app/cli/colour-preset-commands.ts';
import { flashesCommand } from '#src/app/cli/flashes-command.ts';
import { programmerCommands } from '#src/app/cli/programmer-commands.ts';
import { getPropertyCommand } from '#src/app/cli/property-commands.ts';
import { type ConnectionFlags, onStage, printState, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { screenDrawingCommands } from '#src/app/cli/screen-drawing-commands.ts';
import { screenPresetCommands } from '#src/app/cli/screen-preset-commands.ts';
import { screensCommand } from '#src/app/cli/screens-command.ts';
import { showStartCommands } from '#src/app/cli/show-start-commands.ts';
import { watchCommand } from '#src/app/cli/watch-command.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';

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

  yield* printState(state);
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
).pipe(
  Command.withDescription(
    'Print the stage’s state as JSON: whether the Opening or the Show plays and how long the Opening still does, the transport, the tempo, beat and Act, the View, where each channel’s values come from, the colour presets, the screen presets, the drawings and what the LED panels show, and how it has the flashes',
  ),
);

/**
 * Writes what the stage's API is as one line of JSON.
 */
const encodeApi = Schema.encodeEffect(Schema.fromJsonString(StageApi));

/**
 * Prints what the stage's API is, its version and its own WebSocket messages, as one line of JSON in the client's
 * words.
 */
const getApi = Effect.fn('getApi')(function* ({ webSocket }: ConnectionFlags) {
  const api = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.api;
  });

  const line = yield* encodeApi(api).pipe(Effect.orDie);

  yield* Console.log(line);
});

/**
 * `remote get-api`: prints what the stage's API is as JSON.
 */
const getApiCommand = Command.make(
  'get-api',
  {
    webSocket: webSocketFlag,
  },
  getApi,
).pipe(Command.withDescription('Print the stage’s API as JSON: its version, which a client compares with the one it was built for, and the stage’s own WebSocket messages'));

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
    pitch: schemaFlag(Primitive.Finite, 'pitch', PitchDegrees).pipe(Flag.withDefault(PitchDegrees.make(0)), Flag.withDescription('Tilt added to the View, degrees from -75 to 70; positive looks up')),
    view: wordFlag('view', StageView.literals).pipe(Flag.withDescription('The View to watch from')),
    webSocket: webSocketFlag,
    yaw: schemaFlag(Primitive.Finite, 'yaw', Degrees).pipe(Flag.withDefault(Degrees.make(0)), Flag.withDescription('Turn added to the View, degrees about the vertical; positive turns left')),
    zoom: schemaFlag(Primitive.Finite, 'zoom', ViewZoom).pipe(Flag.withDefault(ViewZoom.make(1)), Flag.withDescription('The zoom, 1 to 7: it multiplies the focal length, so 2 shows half the height')),
  },
  setView,
).pipe(Command.withDescription('Show the stage from a View'));

/**
 * What `set-transport` is given: the moment, whether the Show plays on from it, and how fast.
 */
interface TransportFlags extends ConnectionFlags {
  readonly playing: boolean;
  readonly rate: Rate;
  readonly time: TransportSeconds;
}

/**
 * Moves the transport to a moment of the Score, held or playing.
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
 * `remote set-transport`: moves the transport to a moment, playing or held.
 */
const setTransportCommand = Command.make(
  'set-transport',
  {
    playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Play on from the moment instead of holding it')),
    rate: schemaFlag(Primitive.Finite, 'rate', Rate).pipe(Flag.withDefault(Rate.make(1)), Flag.withDescription('How fast it plays, a multiple of real time, 0 to 8; 1 plays the Score at 128 BPM')),
    time: schemaFlag(Primitive.Finite, 'time', TransportSeconds).pipe(Flag.withMetavar('seconds'), Flag.withDescription('The moment of the Score in seconds; the stage wraps a moment outside 0 to 90 into the loop')),
    webSocket: webSocketFlag,
  },
  setTransport,
).pipe(Command.withDescription('Move the transport to a moment of the Score, held unless --playing'));

/**
 * What `release` is given: the channels to release, every channel where none is named.
 */
interface ReleaseFlags extends ConnectionFlags {
  readonly channels: readonly ProgrammerChannel[];
}

/**
 * Releases the channels named, or every channel, so playback plays them again.
 */
const release = Effect.fn('release')(function* ({ channels, webSocket }: ReleaseFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.release(
      Array.match(channels, {
        onEmpty: Function.constant({}),
        onNonEmpty: (named) => {
          return {
            channels: named,
          };
        },
      }),
    );
  });
  yield* Console.log(Array.isReadonlyArrayNonEmpty(channels) ? `released ${Array.join(channels, ', ')}` : 'released every channel');
});

/**
 * `remote release`: releases the programmer's values on some or all channels.
 */
const releaseCommand = Command.make(
  'release',
  {
    channels: wordFlag('channel', ProgrammerChannel.literals).pipe(Flag.atLeast(0), Flag.withDescription('A channel to release (show, fixtures, trusses, lasers, strobes, pixel-lines or screens); repeatable; every channel when none is named')),
    webSocket: webSocketFlag,
  },
  release,
).pipe(Command.withDescription('Release the programmer’s values, so playback plays those channels again from the transport’s moment'));

/**
 * Jumps the transport to the start of the next Act.
 */
const nextAct = Effect.fn('nextAct')(function* ({ webSocket }: ConnectionFlags) {
  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.nextAct;
  });
  yield* Console.log('moved to the next Act');
});

/**
 * `remote next-act`: jumps the transport to the start of the next Act.
 */
const nextActCommand = Command.make(
  'next-act',
  {
    webSocket: webSocketFlag,
  },
  nextAct,
).pipe(Command.withDescription('Jump the transport to the start of the next Act, from the last back to the first'));

/**
 * `remote`: changes and reads the running stage over Remote Control, in a lighting desk's words and units.
 */
export const remoteCommand = Command.make('remote').pipe(
  Command.withSubcommands([
    infoCommand,
    getApiCommand,
    getStateCommand,
    watchCommand,
    setViewCommand,
    setTransportCommand,
    nextActCommand,
    ...showStartCommands,
    ...programmerCommands,
    screensCommand,
    ...colourPresetCommands,
    ...screenPresetCommands,
    ...screenDrawingCommands,
    flashesCommand,
    releaseCommand,
    getPropertyCommand,
  ]),
  Command.withDescription('Change and read the running stage (npm run unreal:game) over Remote Control'),
);
