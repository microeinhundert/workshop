// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema, Struct } from 'effect';

import { Degrees } from '#src/shared/model/desk-measures.ts';
import { Forbidden } from '#src/shared/model/forbidden-field.ts';
import { repeatedNameRefusal } from '#src/shared/model/repeated-name.ts';
import { ScreenCrossing } from '#src/shared/model/screen-crossing.ts';
import { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { layersOf, overridesOf, PANEL_COUNT, usesOf } from '#src/shared/model/screen-lists.ts';
import { ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import { ScreenFit, ScreenFrame, ScreenSurfaces } from '#src/shared/model/screen-words.ts';
import { selectionOver } from '#src/shared/model/selection.ts';
import { picturesRefusal } from '#src/shared/model/stack-pictures.ts';

/**
 * What a selection counts, in the words of the panels.
 */
const PANEL_ORDER = 'What is counted: each panel by itself (`Heads`), the lines of panels at one place across the Stage, where a whole line shares a place, or the places within a line, where the first of every line shares one.';

/**
 * Which of a group's LED panels a use covers, and the place each
 * has. A panel neither pans nor tilts, so the wings mirror neither.
 */
export const PanelSelection = selectionOver(PANEL_COUNT)
  .mapFields(Struct.omit(['isPanMirrored', 'isTiltMirrored']))
  .mapFields(
    Struct.evolve({
      order: (order) => {
        return order.annotate({
          description: PANEL_ORDER,
        });
      },
    }),
  );

/**
 * Which of a group's LED panels a use covers.
 */
export type PanelSelection = typeof PanelSelection.Type;

/**
 * The fields of a use beside what it shows.
 */
const SHOWN_HOW = {
  crossing: ScreenCrossing.annotate({
    description: 'How the picture comes in over what the panels showed before. Left out, it cuts in at once.',
  }).pipe(Schema.optionalKey),
  fit: ScreenFit.annotate({
    default: 'fill',
    description: 'How the picture stands in its frame.',
  }).pipe(Schema.optionalKey),
  frame: ScreenFrame.annotate({
    default: 'canvas',
    description: 'What the picture is laid out in: one frame for all the panels, or one for each.',
  }).pipe(Schema.optionalKey),
  isBackFlipped: Schema.Boolean.annotate({
    default: true,
    description: 'Whether the backs of the flown battens show the picture the right way round for whoever stands behind them. Otherwise they show it as if the panel were clear.',
  }).pipe(Schema.optionalKey),
  isResynced: Schema.Boolean.annotate({
    default: false,
    description: 'Whether every cycle starts on the show’s clock again. Otherwise a layer the panels showed already carries on from where its cycle was.',
  }).pipe(Schema.optionalKey),
  overrides: overridesOf(ScreenOverride)
    .annotate({
      description: 'What it changes in the layers it shows, each layer named once. A field left out stays as the layer has it, and so does the preset itself.',
    })
    .pipe(Schema.optionalKey),
  phaseAcross: Degrees.annotate({
    default: Degrees.make(0),
    description: 'How far the last panel of the selection runs behind the first in every cycle, degrees, the others spread between them. 360 sends one cycle across.',
  }).pipe(Schema.optionalKey),
  selection: PanelSelection.annotate({
    description: 'Which of the group’s panels it covers, and the place each has in the spread of `PhaseAcross`. The panels are counted from the audience’s left. Left out, it covers them all.',
  }).pipe(Schema.optionalKey),
  surfaces: ScreenSurfaces.annotate({
    default: 'all',
    description: 'The group of panels it covers.',
  }).pipe(Schema.optionalKey),
};

/**
 * A use of the screens that shows a preset and follows it.
 */
export const PresetUse = Schema.Struct({
  layers: Forbidden,
  ...SHOWN_HOW,
  preset: ScreenPresetName.annotate({
    description: 'The screen preset it shows, one the Desk stored. It follows the preset: storing the name again changes what it shows. A use gives this or `Layers`, never both.',
  }),
}).check(
  Schema.makeFilter(({ overrides }) => {
    return repeatedNameRefusal('overrides', overrides);
  }),
);

/**
 * A use of the screens that shows layers of its own.
 */
export const LayersUse = Schema.Struct({
  preset: Forbidden,
  ...SHOWN_HOW,
  layers: layersOf(ScreenLayer).annotate({
    description: 'The layers it shows, the lowest first, each under a name of its own. A use gives these or `Preset`, never both.',
  }),
}).check(
  Schema.makeFilter(({ layers }) => {
    return repeatedNameRefusal('layers', layers);
  }),
  Schema.makeFilter(({ overrides }) => {
    return repeatedNameRefusal('overrides', overrides);
  }),
  Schema.makeFilter(({ layers, overrides }) => {
    return picturesRefusal(layers, overrides);
  }),
);

/**
 * One picture on some of the LED panels: a screen preset or layers of its own, never both, and how the panels show it.
 */
export const ScreenUse = Schema.Union([PresetUse, LayersUse], {
  mode: 'oneOf',
});

/**
 * One picture on some of the LED panels.
 */
export type ScreenUse = typeof ScreenUse.Type;

/**
 * What to show on the LED panels (`setScreens`).
 */
export const ScreensCommand = Schema.Struct({
  uses: usesOf(ScreenUse).annotate({
    description: 'The pictures and the panels that show them, applied in order: a later one wins where two cover the same panel. A panel none of them covers keeps what it shows.',
  }),
});

/**
 * What to show on the LED panels.
 */
export type ScreensCommand = typeof ScreensCommand.Type;
