import { Function, Schema, Struct } from 'effect';

import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { UnrealView } from '#src/shared/api/unreal-view.ts';
import { ColourPreset, ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import { FlashForecast } from '#src/shared/model/flash-forecast.ts';
import { FlashesCommand } from '#src/shared/model/flashes-command.ts';
import { LightColour } from '#src/shared/model/light-colour.ts';
import { ControlSource, ProgrammerChannel, ReleaseCommand } from '#src/shared/model/programmer-channel.ts';
import { Rate, TransportSeconds } from '#src/shared/model/show-measures.ts';
import { LaserCue } from '#src/shared/model/show-parameters.ts';
import { StageAnswer } from '#src/shared/model/stage-answer.ts';
import { StageApi } from '#src/shared/model/stage-api.ts';
import { ChannelsColour, PresetColour } from '#src/shared/model/stage-colour.ts';
import { StageTransport } from '#src/shared/model/stage-transport.ts';
import { ViewCommand } from '#src/shared/model/view-command.ts';

/**
 * `FPerihelionColorValue`, a colour by its own channels.
 */
const WireLightColour = LightColour.pipe(
  Schema.encodeKeys({
    blue: 'B',
    green: 'G',
    red: 'R',
  }),
);

/**
 * The names of the fields of a colour that may follow a preset, in either form: each names the other's too, to refuse
 * them.
 */
const COLOUR_NAMES = {
  blue: 'B',
  green: 'G',
  preset: 'Preset',
  red: 'R',
} as const satisfies { readonly [Key in keyof typeof PresetColour.fields]: string };

/**
 * `FPerihelionColor`, a colour by its own channels or by the preset it follows. One that gives both is not written, as
 * the stage refuses it.
 */
export const WireColour = Schema.Union([ChannelsColour.pipe(Schema.encodeKeys(COLOUR_NAMES)), PresetColour.pipe(Schema.encodeKeys(COLOUR_NAMES))], {
  mode: 'oneOf',
});

/**
 * `FPerihelionColorPreset`, a colour under a name.
 */
export const WireColourPreset = ColourPreset.mapFields(
  Struct.evolve({
    color: Function.constant(WireLightColour),
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    name: 'Name',
  }),
);

/**
 * `FPerihelionColorPresets`, the command of `SetColorPresets`.
 */
export const WireColourPresets = ColourPresetsCommand.mapFields(
  Struct.evolve({
    presets: Function.constant(Schema.Array(WireColourPreset)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    presets: 'Presets',
  }),
);

/**
 * `FPerihelionColorPresetRemoval`, the command of `RemoveColorPresets`.
 */
export const WireColourPresetRemoval = ColourPresetRemoval.pipe(
  Schema.encodeKeys({
    names: 'Names',
  }),
);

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
const WireChannel = Schema.Literals(['Show', 'Fixtures', 'Trusses', 'Lasers', 'Strobes', 'PixelLines', 'Screens']).transform(ProgrammerChannel.literals);

/**
 * `FPerihelionTransport`, the command of `SetTransport`, its moment and its rate each a `TOptional`.
 */
export const WireTransport = StageTransport.mapFields(
  Struct.evolve({
    rate: Function.constant(deskOptional('Rate', Rate)),
    seconds: Function.constant(deskOptional('Seconds', TransportSeconds)),
  }),
).pipe(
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
 * `FPerihelionFlashes`, the command of `SetFlashes`, each field a `TOptional`.
 */
export const WireFlashes = FlashesCommand.mapFields(
  Struct.evolve({
    areSoftened: Function.constant(deskOptional('bAreSoftened', Schema.Boolean)),
    isWarningGiven: Function.constant(deskOptional('bIsWarningGiven', Schema.Boolean)),
  }),
).pipe(
  Schema.encodeKeys({
    areSoftened: 'bAreSoftened',
    isWarningGiven: 'bIsWarningGiven',
  }),
);

/**
 * `EPerihelionFlashForecast` by the names Remote Control writes.
 */
export const WireFlashForecast = Schema.Literals(['Looking', 'NoneHeldBack', 'SomeHeldBack']).transform(FlashForecast.literals);

/**
 * `FPerihelionAnswer`, what every command answers that programs lights which can flash the room.
 */
export const WireStageAnswer = StageAnswer.mapFields(
  Struct.evolve({
    flashForecast: Function.constant(WireFlashForecast),
  }),
).pipe(
  Schema.encodeKeys({
    flashForecast: 'FlashForecast',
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
