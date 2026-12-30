// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Degrees, PitchDegrees, ProgrammerChannel, Rate, StageApi, StageTransport, StageView, TransportSeconds, type ViewCommand, ViewZoom } from '@microeinhundert/perihelion-remote-control';
import { Array, Console, Effect, Function, Option, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { getPropertyCommand } from '#src/app/cli/get-property-command.ts';
import { given } from '#src/app/cli/given-flag.ts';
import { type ConnectionFlags, onStage, printState, webSocketFlag } from '#src/app/cli/remote-connection.ts';
import { removeColourPresetsCommand } from '#src/app/cli/remove-color-presets-command.ts';
import { removeScreenDrawingsCommand } from '#src/app/cli/remove-screen-drawings-command.ts';
import { removeScreenPresetsCommand } from '#src/app/cli/remove-screen-presets-command.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { setColourPresetsCommand } from '#src/app/cli/set-color-presets-command.ts';
import { setFixturesCommand } from '#src/app/cli/set-fixtures-command.ts';
import { setFlashesCommand } from '#src/app/cli/set-flashes-command.ts';
import { setLasersCommand } from '#src/app/cli/set-lasers-command.ts';
import { setPixelLinesCommand } from '#src/app/cli/set-pixel-lines-command.ts';
import { setScreenDrawingsCommand } from '#src/app/cli/set-screen-drawings-command.ts';
import { setScreenPresetsCommand } from '#src/app/cli/set-screen-presets-command.ts';
import { setScreensCommand } from '#src/app/cli/set-screens-command.ts';
import { setShowCommand } from '#src/app/cli/set-show-command.ts';
import { setStrobesCommand } from '#src/app/cli/set-strobes-command.ts';
import { setTrussesCommand } from '#src/app/cli/set-trusses-command.ts';
import { skipOpeningCommand } from '#src/app/cli/skip-opening-command.ts';
import { startShowCommand } from '#src/app/cli/start-show-command.ts';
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
 * Prints what the stage's API is, its version and its own
 * WebSocket messages, as one line of JSON in the client's words.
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
 * What the flags say about the transport, written as the client's command with only what they name.
 */
const TransportChoice = Schema.Struct({
  isPlaying: Schema.toType(StageTransport.fields.isPlaying),
  rate: given(Rate),
  seconds: given(TransportSeconds),
});

/**
 * Writes what the flags say as the client's command.
 */
const transportOf = Schema.encodeEffect(TransportChoice);

/**
 * What the transport did, as a person reads it.
 */
const transportLine = ({ isPlaying, seconds }: typeof TransportChoice.Type) => {
  if (Option.isSome(seconds)) {
    return `moved to ${seconds.value} s`;
  }

  if (isPlaying) {
    return 'playing on from where it stood';
  }

  return 'held where it stands';
};

/**
 * Holds the transport or plays it on, where it stands or from a moment of the Score.
 */
const setTransport = Effect.fn('setTransport')(function* ({ webSocket, ...choice }: ConnectionFlags & typeof TransportChoice.Type) {
  const command = yield* transportOf(choice).pipe(Effect.orDie);

  yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.setTransport(command);
  });
  yield* Console.log(transportLine(choice));
});

/**
 * `remote set-transport`: holds the transport or plays it on, where it stands or from a moment.
 */
const setTransportCommand = Command.make(
  'set-transport',
  {
    isPlaying: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Play on instead of holding')),
    rate: schemaFlag(Primitive.Finite, 'rate', Rate).pipe(Flag.optional, Flag.withDescription('How fast the Show plays, a multiple of real time, 0 to 8; 1 plays the Score at 128 BPM. The rate stays as it is where none is given')),
    seconds: schemaFlag(Primitive.Finite, 'time', TransportSeconds).pipe(
      Flag.optional,
      Flag.withMetavar('seconds'),
      Flag.withDescription('The moment of the Score to jump to, in seconds; the stage wraps a moment outside 0 to 90 into the loop. A jump ends an Opening that plays. The transport stays where it is where none is given, in the Opening or in the Show'),
    ),
    webSocket: webSocketFlag,
  },
  setTransport,
).pipe(Command.withDescription('Hold the transport, or play it on with --playing, where it stands or from a moment of the Score'));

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
    startShowCommand,
    skipOpeningCommand,
    setShowCommand,
    setFixturesCommand,
    setTrussesCommand,
    setLasersCommand,
    setStrobesCommand,
    setPixelLinesCommand,
    setScreensCommand,
    setColourPresetsCommand,
    removeColourPresetsCommand,
    setScreenPresetsCommand,
    removeScreenPresetsCommand,
    setScreenDrawingsCommand,
    removeScreenDrawingsCommand,
    setFlashesCommand,
    releaseCommand,
    getPropertyCommand,
  ]),
  Command.withDescription('Change and read the running stage (npm run unreal:game) over Remote Control'),
);
