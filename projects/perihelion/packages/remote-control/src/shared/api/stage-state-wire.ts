import { Function, Schema, Struct } from 'effect';

import { WireColourPreset } from '#src/shared/api/colour-wire.ts';
import { WireFlashForecast } from '#src/shared/api/flashes-wire.ts';
import { WireControlSource } from '#src/shared/api/release-wire.ts';
import { reported } from '#src/shared/api/reported-screens.ts';
import { WireStoredDrawing } from '#src/shared/api/screen-drawings-wire.ts';
import { WireScreenPreset, WireScreenUse } from '#src/shared/api/screens-wire.ts';
import { WireShowPhase } from '#src/shared/api/show-start-wire.ts';
import { UnrealView } from '#src/shared/api/view-wire.ts';
import type { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import { ScreenUseState } from '#src/shared/model/screen-use-state.ts';
import type { ScreenUse } from '#src/shared/model/screens-command.ts';
import { StageState } from '#src/shared/model/stage-state.ts';

/**
 * How the screens' content in the stage's state is read.
 */
interface ScreensRead<Preset, Use> {
  readonly preset: Schema.Codec<ScreenPreset, Preset>;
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
  flashForecast: 'FlashForecast',
  headsWithoutImage: 'HeadsWithoutImage',
  isFlashWarningGiven: 'bIsFlashWarningGiven',
  isPlaying: 'bIsPlaying',
  lasersSource: 'LasersSource',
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
  showSource: 'ShowSource',
  strobesSource: 'StrobesSource',
  tempo: 'Tempo',
  trussesSource: 'TrussesSource',
  view: 'View',
  yaw: 'Yaw',
  zoom: 'Zoom',
} as const satisfies { readonly [Key in keyof typeof StageState.fields]: string };

/**
 * The fields of the state that hold no content of the screens, as Remote Control reads them.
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
 * `FPerihelionStageState` with the screens' content read as given.
 */
const stateWith = <Preset, Use>({ preset, use }: ScreensRead<Preset, Use>) => {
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
    }),
  ).pipe(Schema.encodeKeys(STATE_NAMES));
};

/**
 * `FPerihelionStageState` by its fields, as its reference tells it.
 */
export const WireStageState = stateWith({
  preset: WireScreenPreset,
  use: WireScreenUse,
});

/**
 * `FPerihelionStageState` as `GetState` answers it and as each push of the stage's
 * state carries it, where the screens' content is written with every field.
 */
export const WireReportedState = stateWith({
  preset: reported(WireScreenPreset),
  use: reported(WireScreenUse),
});
