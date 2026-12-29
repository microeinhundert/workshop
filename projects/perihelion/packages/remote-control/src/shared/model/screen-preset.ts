// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { DESK_NAME_FORM } from '#src/shared/model/desk-name.ts';
import { repeatedNameRefusal } from '#src/shared/model/repeated-name.ts';
import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { layersOf } from '#src/shared/model/screen-lists.ts';
import { ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import { picturesRefusal } from '#src/shared/model/stack-pictures.ts';
import { MOST_PRESETS, storedRefusal } from '#src/shared/model/stored-presets.ts';

/**
 * A picture for the screens under a name, which every use that names it shows.
 */
export const ScreenPreset = Schema.Struct({
  layers: layersOf(ScreenLayer).annotate({
    description: 'Its layers, the lowest first, each under a name of its own.',
  }),
  name: ScreenPresetName.annotate({
    description: `The name. ${DESK_NAME_FORM}`,
  }),
}).check(
  Schema.makeFilter(({ layers }) => {
    return repeatedNameRefusal('layers', layers);
  }),
  Schema.makeFilter(({ layers }) => {
    return picturesRefusal(layers);
  }),
);

/**
 * A picture for the screens under a name.
 */
export type ScreenPreset = typeof ScreenPreset.Type;

/**
 * Pictures for the screens to store under their names (`setScreenPresets`).
 */
export const ScreenPresetsCommand = Schema.Struct({
  presets: Schema.Array(ScreenPreset).annotate({
    description: `The presets, stored in order. A name the Desk holds takes the new layers, and every use that shows it shows those from the next frame on. The Desk holds ${MOST_PRESETS}.`,
  }),
}).check(Schema.makeFilter(storedRefusal));

/**
 * Pictures for the screens to store under their names.
 */
export type ScreenPresetsCommand = typeof ScreenPresetsCommand.Type;

/**
 * Screen presets to remove (`removeScreenPresets`).
 */
export const ScreenPresetRemoval = Schema.Struct({
  names: Schema.Array(ScreenPresetName).annotate({
    description: 'The names of the presets, each one the Desk stored. A use that shows one keeps its last layers as its own.',
  }),
});

/**
 * Screen presets to remove.
 */
export type ScreenPresetRemoval = typeof ScreenPresetRemoval.Type;
