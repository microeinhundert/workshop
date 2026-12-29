import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Record, Schema, Struct } from 'effect';

import { PresetName } from '#src/shared/model/colour-preset.ts';
import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { PassBeats, StepWidth } from '#src/shared/model/phaser.ts';
import { CrossingBeats } from '#src/shared/model/screen-crossing.ts';
import { EffectDegrees } from '#src/shared/model/screen-effect-measures.ts';
import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { CycleBeats, LayerName } from '#src/shared/model/screen-measures.ts';
import type { ScreenUse } from '#src/shared/model/screens-command.ts';
import { SelectionCount, SelectionGroups, SelectionOffset } from '#src/shared/model/selection.ts';

/**
 * A phaser or a swing nobody runs, as the engine writes the struct.
 */
const UNRUN = {
  Beats: 4,
  Phases: [],
  Steps: [],
};

/**
 * A channel of whole numbers a command left out, as the engine writes the struct.
 */
const NO_COUNTS = {
  Phaser: UNRUN,
  Values: [],
};

/**
 * A channel of numbers a command left out, as the engine writes the struct.
 */
const NO_NUMBERS = {
  ...NO_COUNTS,
  bIsStepped: false,
  Swing: UNRUN,
};

/**
 * The channels a command left out, of whole numbers and of any.
 */
export const UNSAID_CHANNELS: readonly Schema.JsonObject[] = [NO_COUNTS, NO_NUMBERS];

/**
 * Fields of names, each of one value.
 */
const each = (names: readonly string[], value: Schema.Json) => {
  return Record.fromIterableWith(names, (name) => {
    return [name, value];
  });
};

/**
 * The mask of a layer whose command gives none, as the engine writes `FPerihelionScreenMask`.
 */
export const NO_MASK: Schema.JsonObject = {
  ...each(['bIsInverted', 'DrawOrder', 'RevealKind'], {}),
  ...each(['Level', 'PositionAcross', 'PositionUp', 'Rotation', 'Scale', 'Stretch'], NO_NUMBERS),
  ...each(['Draw', 'Fill', 'Outline', 'Reveal', 'RevealAngle', 'Trace'], NO_NUMBERS),
  Drawing: '',
  Effects: [],
};

/**
 * The parameters of a layer whose command gives none, as the engine writes `FPerihelionScreenLayerParameters`.
 */
export const NO_PARAMETERS: Schema.JsonObject = {
  ...each(['Beats', 'bIsMirroredAcross', 'bIsMirroredUp', 'Blend', 'Curve', 'Direction', 'DrawOrder', 'Paint', 'RevealKind', 'Seed'], {}),
  ...each(['Contrast', 'Density', 'Distortion', 'First', 'Glow', 'Level', 'PaletteShift', 'Phase'], NO_NUMBERS),
  ...each(['PositionAcross', 'PositionUp', 'Rotation', 'Scale', 'Second', 'Softness', 'Stretch', 'Width'], NO_NUMBERS),
  ...each(['Draw', 'Fill', 'Outline', 'Reveal', 'RevealAngle', 'Trace'], NO_NUMBERS),
  ...each(['Count', 'Detail', 'RepeatAcross', 'RepeatUp', 'Segments'], NO_COUNTS),
  ...each(['Effects', 'Elements', 'Palette'], []),
  Drawing: '',
  Mask: NO_MASK,
};

/**
 * The fields the command of a layer gives, as the engine writes them: one that stands still
 * under a hue shift, with a swing on its level, a colour of a preset with its channels at zero,
 * a black one with an empty preset, and an effect with the fields its kind does not read.
 */
const LAYER = unindent`
  {
    "Name": "Rings", "Generator": "Rings", "Beats": {"Beats": 0},
    "Palette": [{"R": 0, "G": 0, "B": 0, "Preset": "Accent"}, {"R": 0, "G": 0, "B": 0, "Preset": ""}],
    "Effects": [{
      "Kind": "HueShift",
      "Wet": {"Values": [], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
      "Amount": {"Values": [90], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
      "Angle": {"Values": [], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
      "Size": {"Values": [], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
      "Count": {"Values": [], "Phaser": {"Beats": 4, "Phases": [], "Steps": []}},
      "Seed": {},
      "Beats": {}
    }],
    "Level": {"Values": [], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": [
      {"Value": 0, "Width": 1, "Transition": 1}, {"Value": -0.5, "Width": 1, "Transition": 1}
    ]}}
  }
`;

/**
 * The layer as the engine writes `FPerihelionScreenLayer`, every field with it.
 */
export const reportedLayer = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject))(LAYER).pipe(
  Effect.orDie,
  Effect.map((given) => {
    return Struct.assign(NO_PARAMETERS, given);
  }),
);

/**
 * How a use shows its picture where its command says nothing of it, as the engine writes `FPerihelionScreenUse`.
 */
export const SHOWN = {
  bIsBackFlipped: true,
  bIsResynced: false,
  Crossing: {
    Beats: 4,
    Kind: 'Cut',
    Start: 'Now',
  },
  Fit: 'Fill',
  Frame: 'Canvas',
  PhaseAcross: 0,
  Selection: {
    bIsPanMirrored: false,
    bIsTiltMirrored: false,
    Blocks: 1,
    Every: 1,
    Groups: 0,
    Offset: 0,
    Order: 'Heads',
    Wings: 1,
  },
  Surfaces: 'All',
};

/**
 * How a use shows its picture as the client reads `SHOWN`.
 */
export const SHOWN_AS_READ = {
  crossing: {
    beats: CrossingBeats.make(4),
    kind: 'cut',
    start: 'now',
  },
  fit: 'fill',
  frame: 'canvas',
  isBackFlipped: true,
  isResynced: false,
  phaseAcross: Degrees.make(0),
  selection: {
    blocks: SelectionCount.make(1),
    every: SelectionCount.make(1),
    groups: SelectionGroups.make(0),
    offset: SelectionOffset.make(0),
    order: 'heads',
    wings: SelectionCount.make(1),
  },
  surfaces: 'all',
} as const satisfies Partial<ScreenUse>;

/**
 * The layer as the client reads `reportedLayer`.
 */
export const RINGS = ScreenLayer.make({
  beats: CycleBeats.make(0),
  effects: [
    {
      amount: EffectDegrees.make(90),
      kind: 'hue-shift',
    },
  ],
  generator: 'rings',
  level: {
    swing: {
      beats: PassBeats.make(4),
      steps: [
        {
          transition: Level.make(1),
          value: 0,
          width: StepWidth.make(1),
        },
        {
          transition: Level.make(1),
          value: -0.5,
          width: StepWidth.make(1),
        },
      ],
    },
  },
  name: LayerName.make('Rings'),
  palette: [
    {
      preset: PresetName.make('Accent'),
    },
    {
      blue: Level.make(0),
      green: Level.make(0),
      red: Level.make(0),
    },
  ],
});
