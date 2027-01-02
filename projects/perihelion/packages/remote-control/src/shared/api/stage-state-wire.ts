import { Function, Schema, Struct } from 'effect';

import { WireColourPreset } from '#src/shared/api/colour-wire.ts';
import { WireFlashForecast } from '#src/shared/api/flashes-wire.ts';
import { WireControlSource } from '#src/shared/api/release-wire.ts';
import { reported } from '#src/shared/api/reported-fields.ts';
import { WireStoredDrawing } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenPreset, WireScreenUse } from '#src/shared/api/screens-wire.ts';
import { WireShowPhase } from '#src/shared/api/show-start-wire.ts';
import { WireShowState, WireTrackState } from '#src/shared/api/track-wire.ts';
import { UnrealView } from '#src/shared/api/view-wire.ts';
import type { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import { ScreenUseState } from '#src/shared/model/screen-use-state.ts';
import type { ScreenUse } from '#src/shared/model/screens-command.ts';
import type { ShowState } from '#src/shared/model/show-state.ts';
import { StageState } from '#src/shared/model/stage-state.ts';
import type { TrackState } from '#src/shared/model/track-state.ts';

/**
 * How the parts of the stage's state are read that have fields
 * to leave out: the screens' content, the Show and the Track.
 */
interface PartsRead<Preset, Use, Show, Track> {
  readonly preset: Schema.Codec<ScreenPreset, Preset>;
  readonly show: Schema.Codec<ShowState, Show>;
  readonly track: Schema.Codec<TrackState, Track>;
  readonly use: Schema.Codec<ScreenUse, Use>;
}

/**
 * The names of the fields of `FPerihelionStageState`.
 */
const STATE_NAMES = {
  act: 'Act',
  areFlashesSoftened: 'bAreFlashesSoftened',
  areScreensHeldBack: 'bAreScreensHeldBack',
  beat: 'Beat',
  colorPresets: 'ColorPresets',
  controlSource: 'ControlSource',
  fixturesSource: 'FixturesSource',
  flashesHeldBack: 'FlashesHeldBack',
  flashesLeftOut: 'FlashesLeftOut',
  flashForecast: 'FlashForecast',
  headsWithoutImage: 'HeadsWithoutImage',
  isFlashWarningGiven: 'bIsFlashWarningGiven',
  isLookingOverScore: 'bIsLookingOverScore',
  isPlaying: 'bIsPlaying',
  lasersSource: 'LasersSource',
  lengthSeconds: 'LengthSeconds',
  mostFlashesASecond: 'MostFlashesASecond',
  mostFlashesInFiveSeconds: 'MostFlashesInFiveSeconds',
  openingSecondsLeft: 'OpeningSecondsLeft',
  phase: 'Phase',
  pitch: 'Pitch',
  pixelLinesSource: 'PixelLinesSource',
  rate: 'Rate',
  screenDrawings: 'ScreenDrawings',
  screenPresets: 'ScreenPresets',
  screens: 'Screens',
  screensSource: 'ScreensSource',
  seconds: 'Seconds',
  show: 'Show',
  showLengthSeconds: 'ShowLengthSeconds',
  showSeconds: 'ShowSeconds',
  showSource: 'ShowSource',
  strobesSource: 'StrobesSource',
  tempo: 'Tempo',
  track: 'Track',
  trussesSource: 'TrussesSource',
  view: 'View',
  yaw: 'Yaw',
  zoom: 'Zoom',
} as const satisfies { readonly [Key in keyof typeof StageState.fields]: string };

/**
 * The fields of the state that leave nothing out, as Remote Control reads them.
 */
const STATE_FIELDS = {
  colorPresets: Function.constant(Schema.Array(WireColourPreset)),
  controlSource: Function.constant(WireControlSource),
  fixturesSource: Function.constant(WireControlSource),
  flashForecast: Function.constant(WireFlashForecast),
  lasersSource: Function.constant(WireControlSource),
  phase: Function.constant(WireShowPhase),
  pixelLinesSource: Function.constant(WireControlSource),
  screenDrawings: Function.constant(Schema.Array(WireStoredDrawing)),
  screensSource: Function.constant(WireControlSource),
  showSource: Function.constant(WireControlSource),
  strobesSource: Function.constant(WireControlSource),
  trussesSource: Function.constant(WireControlSource),
  view: Function.constant(UnrealView),
};

/**
 * `FPerihelionStageState` with the screens' content, the Show and the Track read as given.
 */
const stateWith = <Preset, Use, Show, Track>({ preset, show, track, use }: PartsRead<Preset, Use, Show, Track>) => {
  const useState = ScreenUseState.mapFields(
    Struct.evolve({
      use: Function.constant(use),
    }),
  ).pipe(
    Schema.encodeKeys({
      crossed: 'Crossed',
      use: 'Use',
    }),
  );

  return StageState.mapFields(
    Struct.evolve({
      ...STATE_FIELDS,
      screenPresets: Function.constant(Schema.Array(preset)),
      screens: Function.constant(Schema.Array(useState)),
      show: Function.constant(show),
      track: Function.constant(track),
    }),
  ).pipe(Schema.encodeKeys(STATE_NAMES));
};

/**
 * `FPerihelionStageState` by its fields, as its reference tells it.
 */
export const WireStageState = stateWith({
  preset: WireScreenPreset,
  show: WireShowState,
  track: WireTrackState,
  use: WireScreenUse,
});

/**
 * `FPerihelionStageState` as `GetState` answers it and as each push of the stage's state
 * carries it, where the screens' content, the Show and the Track are written with every field.
 */
export const WireReportedState = stateWith({
  preset: reported(WireScreenPreset),
  show: reported(WireShowState),
  track: reported(WireTrackState),
  use: reported(WireScreenUse),
});
