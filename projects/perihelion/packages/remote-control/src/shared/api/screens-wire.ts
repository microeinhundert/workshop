import { Function, Schema, Struct } from 'effect';

import { WireScreenLayer, WireScreenOverride } from '#src/shared/api/screen-layer-wire.ts';
import { WireScreenCrossingKind, WireScreenCrossingStart, WireScreenFit, WireScreenFrame, WireScreenSurfaces } from '#src/shared/api/screen-words-wire.ts';
import { WireSelectionOrder } from '#src/shared/api/selection-wire.ts';
import { ScreenCrossing } from '#src/shared/model/screen-crossing.ts';
import { layersOf, overridesOf, usesOf } from '#src/shared/model/screen-lists.ts';
import { ScreenPreset, ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { LayersUse, PanelSelection, PresetUse, ScreensCommand } from '#src/shared/model/screens-command.ts';

/**
 * `FPerihelionScreenCrossing`, how a picture comes in.
 */
const WireScreenCrossing = ScreenCrossing.mapFields(
  Struct.evolve({
    kind: Function.constant(Schema.optionalKey(WireScreenCrossingKind)),
    start: Function.constant(Schema.optionalKey(WireScreenCrossingStart)),
  }),
).pipe(
  Schema.encodeKeys({
    beats: 'Beats',
    kind: 'Kind',
    start: 'Start',
  }),
);

/**
 * `FPerihelionSelection` of LED panels, without the two turns the stage refuses for a panel.
 */
const WirePanelSelection = PanelSelection.mapFields(
  Struct.evolve({
    order: Function.constant(Schema.optionalKey(WireSelectionOrder)),
  }),
).pipe(
  Schema.encodeKeys({
    blocks: 'Blocks',
    every: 'Every',
    groups: 'Groups',
    offset: 'Offset',
    order: 'Order',
    wings: 'Wings',
  }),
);

/**
 * The fields both forms of a use have, as Remote Control reads them.
 */
const SHOWN_HOW = {
  crossing: Function.constant(Schema.optionalKey(WireScreenCrossing)),
  fit: Function.constant(Schema.optionalKey(WireScreenFit)),
  frame: Function.constant(Schema.optionalKey(WireScreenFrame)),
  overrides: Function.constant(Schema.optionalKey(overridesOf(WireScreenOverride))),
  selection: Function.constant(Schema.optionalKey(WirePanelSelection)),
  surfaces: Function.constant(Schema.optionalKey(WireScreenSurfaces)),
};

/**
 * The names of the fields both forms of a use have.
 */
const SHOWN_HOW_NAMES = {
  crossing: 'Crossing',
  fit: 'Fit',
  frame: 'Frame',
  isBackFlipped: 'bIsBackFlipped',
  isResynced: 'bIsResynced',
  overrides: 'Overrides',
  phaseAcross: 'PhaseAcross',
  selection: 'Selection',
  surfaces: 'Surfaces',
} as const satisfies { readonly [Key in Exclude<keyof typeof PresetUse.fields, 'preset'>]: string };

/**
 * `FPerihelionScreenUse` that shows a preset.
 */
const WirePresetUse = PresetUse.mapFields(Struct.evolve(SHOWN_HOW), {
  unsafePreserveChecks: true,
}).pipe(
  Schema.encodeKeys({
    ...SHOWN_HOW_NAMES,
    preset: 'Preset',
  }),
);

/**
 * `FPerihelionScreenUse` that shows layers of its own.
 */
const WireLayersUse = LayersUse.mapFields(
  Struct.evolve({
    ...SHOWN_HOW,
    layers: Function.constant(layersOf(WireScreenLayer)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    ...SHOWN_HOW_NAMES,
    layers: 'Layers',
  }),
);

/**
 * `FPerihelionScreenUse`, one picture on some of the LED panels. One that gives a preset and layers is not written, as
 * the stage refuses it.
 */
export const WireScreenUse = Schema.Union([WirePresetUse, WireLayersUse], {
  mode: 'oneOf',
});

/**
 * `FPerihelionScreens`, the command of `SetScreens`.
 */
export const WireScreens = ScreensCommand.mapFields(
  Struct.evolve({
    uses: Function.constant(usesOf(WireScreenUse)),
  }),
).pipe(
  Schema.encodeKeys({
    uses: 'Uses',
  }),
);

/**
 * `FPerihelionScreenPreset`, layers under a name.
 */
export const WireScreenPreset = ScreenPreset.mapFields(
  Struct.evolve({
    layers: Function.constant(layersOf(WireScreenLayer)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    layers: 'Layers',
    name: 'Name',
  }),
);

/**
 * `FPerihelionScreenPresets`, the command of `SetScreenPresets`.
 */
export const WireScreenPresets = ScreenPresetsCommand.mapFields(
  Struct.evolve({
    presets: Function.constant(Schema.Array(WireScreenPreset)),
  }),
).pipe(
  Schema.encodeKeys({
    presets: 'Presets',
  }),
);

/**
 * `FPerihelionScreenPresetRemoval`, the command of `RemoveScreenPresets`.
 */
export const WireScreenPresetRemoval = ScreenPresetRemoval.pipe(
  Schema.encodeKeys({
    names: 'Names',
  }),
);
