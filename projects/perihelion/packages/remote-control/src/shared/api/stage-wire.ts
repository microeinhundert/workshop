import { Function, Schema, SchemaTransformation, Struct } from 'effect';

import { LaserCue } from '#src/shared/model/lasers-command.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { ControlSource, ProgrammerChannel, ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import { StageApi } from '#src/shared/model/stage-api.ts';
import { StageState } from '#src/shared/model/stage-state.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { StageView } from '#src/shared/model/stage-view.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * An `FLinearColor` as Remote Control writes it, opaque, each of red, green and blue bounded on the wire as the colour
 * bounds it (0 to 1, the bound the stage declares for `R`, `G` and `B`): the stage reads alpha and ignores it, so the
 * client writes 1 and reads none.
 */
export const WireColour = Schema.Struct({
  alpha: Schema.Finite,
  blue: LightColour.fields.blue,
  green: LightColour.fields.green,
  red: LightColour.fields.red,
}).pipe(
  Schema.encodeKeys({
    alpha: 'A',
    blue: 'B',
    green: 'G',
    red: 'R',
  }),
  Schema.decodeTo(
    Schema.toType(LightColour),
    SchemaTransformation.transform({
      decode: (wire) => {
        return {
          blue: wire.blue,
          green: wire.green,
          red: wire.red,
        };
      },
      encode: (colour) => {
        return {
          ...colour,
          alpha: 1,
        };
      },
    }),
  ),
);

/**
 * `EPerihelionView` by the names Remote Control and the stage's command line read and write (each enumerator's display
 * name is its name), decoded to the View it names.
 */
export const UnrealView = Schema.Literals(['Floor', 'InCrowd', 'Crane', 'Booth', 'Solo', 'Stage', 'Hall', 'FrontRow']).transform(StageView.literals);

/**
 * `EPerihelionControlSource` by the names Remote Control reads and writes.
 */
export const WireControlSource = Schema.Literals(['Playback', 'Programmer']).transform(ControlSource.literals);

/**
 * `EPerihelionLaserCue` by the names Remote Control reads and writes, the lasers' look under an answer Cue.
 */
export const WireLaserCue = Schema.Literals(['Sheet', 'Split', 'Off', 'Orbit']).transform(LaserCue.literals);

/**
 * `EPerihelionChannel` by the names Remote Control reads and writes.
 */
const WireChannel = Schema.Literals(['Show', 'Fixtures', 'Trusses', 'Lasers']).transform(ProgrammerChannel.literals);

/**
 * `FPerihelionTransport`, the command of `SetTransport`.
 */
export const WireTransport = StageTransport.pipe(
  Schema.encodeKeys({
    isPlaying: 'bIsPlaying',
    rate: 'Rate',
    seconds: 'Seconds',
  }),
);

/**
 * `FPerihelionRelease`, the command of `Release`: a release of every channel is written without its list, as `{}`.
 */
export const WireRelease = ReleaseCommand.mapFields(
  Struct.evolve({
    channels: Function.constant(Schema.optionalKey(Schema.Array(WireChannel))),
  }),
).pipe(
  Schema.encodeKeys({
    channels: 'Channels',
  }),
);

/**
 * `FPerihelionNextAct`, the command of `NextAct`, which carries nothing: the stage jumps to the next Act.
 */
export const WireNextAct = Schema.Struct({});

/**
 * `FPerihelionViewCommand`, the command of `SetView`.
 */
export const WireViewCommand = ViewCommand.mapFields(
  Struct.evolve({
    view: Function.constant(UnrealView),
  }),
).pipe(
  Schema.encodeKeys({
    pitch: 'Pitch',
    view: 'View',
    yaw: 'Yaw',
    zoom: 'Zoom',
  }),
);

/**
 * `FPerihelionApi`, what `GetApi` answers.
 */
export const WireStageApi = StageApi.pipe(
  Schema.encodeKeys({
    version: 'Version',
    webSocketMessages: 'WebSocketMessages',
  }),
);

/**
 * `FPerihelionStageState`, what `GetState` answers and what each push of the stage's state carries.
 */
export const WireStageState = StageState.mapFields(
  Struct.evolve({
    controlSource: Function.constant(WireControlSource),
    fixturesSource: Function.constant(WireControlSource),
    lasersSource: Function.constant(WireControlSource),
    showSource: Function.constant(WireControlSource),
    trussesSource: Function.constant(WireControlSource),
    view: Function.constant(UnrealView),
  }),
).pipe(
  Schema.encodeKeys({
    act: 'Act',
    beat: 'Beat',
    controlSource: 'ControlSource',
    fixturesSource: 'FixturesSource',
    isPlaying: 'bIsPlaying',
    lasersSource: 'LasersSource',
    pitch: 'Pitch',
    rate: 'Rate',
    seconds: 'Seconds',
    showSource: 'ShowSource',
    tempo: 'Tempo',
    trussesSource: 'TrussesSource',
    view: 'View',
    yaw: 'Yaw',
    zoom: 'Zoom',
  }),
);
