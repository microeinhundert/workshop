import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Record, Schema, Struct } from 'effect';

import { reported } from '#src/shared/api/screens-echo.ts';
import { WireScreenPreset, WireScreenUse } from '#src/shared/api/screens-wire.ts';
import { PresetName } from '#src/shared/model/colour-preset.ts';
import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { PassBeats, StepWidth } from '#src/shared/model/phaser.ts';
import { CrossingBeats } from '#src/shared/model/screen-crossing.ts';
import { EffectDegrees } from '#src/shared/model/screen-effect-measures.ts';
import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { CycleBeats, LayerName, ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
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
 * Fields of names, each of one value.
 */
const each = (names: readonly string[], value: Schema.Json) => {
  return Record.fromIterableWith(names, (name) => {
    return [name, value];
  });
};

/**
 * The parameters of a layer whose command gives none, as the engine writes the struct.
 */
const NO_PARAMETERS: Schema.JsonObject = {
  ...each(['Beats', 'bIsMirroredAcross', 'bIsMirroredUp', 'Blend', 'Curve', 'Direction', 'Seed'], {}),
  ...each(['Contrast', 'Density', 'Distortion', 'First', 'Glow', 'Level', 'PaletteShift', 'Phase'], NO_NUMBERS),
  ...each(['PositionAcross', 'PositionUp', 'Rotation', 'Scale', 'Second', 'Softness', 'Stretch', 'Width'], NO_NUMBERS),
  ...each(['Count', 'Detail', 'RepeatAcross', 'RepeatUp', 'Segments'], NO_COUNTS),
  ...each(['Effects', 'Palette'], []),
};

/**
 * The fields the command of a layer gives, as the engine writes them: one that stands still under a hue shift, with a
 * swing on its level, a colour of a preset with its channels at zero, a black one with an empty preset, and an effect
 * with the fields its kind does not read.
 */
const LAYER = unindent`
  {
    "Name": "Rings", "Generator": "Rings", "Beats": {"Beats": 0},
    "Palette": [{"R": 0, "G": 0, "B": 0, "Preset": "Accent"}, {"R": 0, "G": 0, "B": 0, "Preset": ""}],
    "Effects": [{
      "Kind": "HueShift",
      "Wet": {"Values": [], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
      "Amount": {"Values": [90], "bIsStepped": false, "Phaser": {"Beats": 4, "Phases": [], "Steps": []}, "Swing": {"Beats": 4, "Phases": [], "Steps": []}},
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
 * The layer as the engine writes the struct, every field with it.
 */
const layer = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject))(LAYER).pipe(
  Effect.orDie,
  Effect.map((given) => {
    return Struct.assign(NO_PARAMETERS, given);
  }),
);

/**
 * How a use shows its picture where its command says nothing of it, as the engine writes the struct.
 */
const SHOWN = {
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
const SHOWN_AS_READ = {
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
} as const satisfies Partial<ScreensCommand['uses'][number]>;

/**
 * A layer as the client reads `LAYER`.
 */
const RINGS = ScreenLayer.make({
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

/**
 * What the client reads of a use of the stage's state, given as the engine writes it.
 */
const readUse = Schema.decodeEffect(reported(WireScreenUse));

describe('The screens’ content the stage reports', () => {
  it.effect('is read as its command gave it, without the fields the command left out', () => {
    return Effect.gen(function* () {
      const written = yield* layer;

      const use = yield* readUse({
        ...SHOWN,
        Layers: [written],
        Overrides: [],
        Preset: '',
      });

      const { uses } = ScreensCommand.make({
        uses: [
          {
            ...SHOWN_AS_READ,
            layers: [RINGS],
          },
        ],
      });

      assert.deepStrictEqual([use], uses);
    });
  });

  it.effect('is read as a use of a preset where it names one, with what it changes in a layer', () => {
    return Effect.gen(function* () {
      const use = yield* readUse({
        ...SHOWN,
        Layers: [],
        Overrides: [
          Struct.assign(NO_PARAMETERS, {
            Blend: {
              Blend: 'Screen',
            },
            Name: 'Rings',
          }),
        ],
        Preset: 'House',
      });

      const { uses } = ScreensCommand.make({
        uses: [
          {
            ...SHOWN_AS_READ,
            overrides: [
              {
                blend: 'screen',
                name: LayerName.make('Rings'),
              },
            ],
            preset: ScreenPresetName.make('House'),
          },
        ],
      });

      assert.deepStrictEqual([use], uses);
    });
  });

  it.effect('is read of a stored preset too', () => {
    return Effect.gen(function* () {
      const written = yield* layer;

      const preset = yield* Schema.decodeEffect(reported(WireScreenPreset))({
        Layers: [written],
        Name: 'House',
      });

      assert.deepStrictEqual(
        preset,
        ScreenPreset.make({
          layers: [RINGS],
          name: ScreenPresetName.make('House'),
        }),
      );
    });
  });

  it.effect('is refused where it holds what no command gives, a preset beside layers', () => {
    return Effect.gen(function* () {
      const written = yield* layer;

      const { message } = yield* Effect.flip(
        readUse({
          ...SHOWN,
          Layers: [written],
          Overrides: [],
          Preset: 'House',
        }),
      );

      assert.include(message, 'Expected exactly one member to match');
    });
  });
});
