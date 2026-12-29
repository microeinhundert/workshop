// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * How many LED panels the Stage has: the main wall, ten wings, the booth's front, seven rails and twenty flown battens.
 */
export const PANEL_COUNT = 39;

/**
 * The most layers of a picture.
 */
export const MOST_LAYERS = 4;

/**
 * The most colours of a palette.
 */
export const MOST_PALETTE_COLOURS = 5;

/**
 * The most effects of a layer.
 */
export const MOST_EFFECTS = 4;

/**
 * The most overrides of a use.
 */
export const MOST_OVERRIDES = 16;

/**
 * The most pictures the layers of a picture draw at a point,
 * their echoes, splits, glitches and posterised layers counted.
 */
export const MOST_PICTURES = 24;

/**
 * The most elements of its drawing a layer changes.
 */
export const MOST_ELEMENTS = 32;

/**
 * The most drawings of a command.
 */
export const MOST_DRAWINGS = 4;

/**
 * The most drawings the Desk holds.
 */
export const MOST_STORED_DRAWINGS = 32;

/**
 * The longest `id` of a drawing's element a layer can name, characters.
 */
export const LONGEST_ELEMENT_ID = 128;

/**
 * The most characters of a drawing's text.
 */
export const MOST_SVG_CHARACTERS = 262_144;

/**
 * The layers of a picture, one at least.
 */
export const layersOf = <Layer extends Schema.Top>(layer: Layer) => {
  return Schema.Array(layer).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_LAYERS));
};

/**
 * The colours of a layer, one at least.
 */
export const paletteOf = <Colour extends Schema.Top>(colour: Colour) => {
  return Schema.Array(colour).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_PALETTE_COLOURS));
};

/**
 * The effects of a layer.
 */
export const effectsOf = <Effect extends Schema.Top>(effect: Effect) => {
  return Schema.Array(effect).check(Schema.isMaxLength(MOST_EFFECTS));
};

/**
 * What a layer changes on the elements of its drawing.
 */
export const elementsOf = <Element extends Schema.Top>(element: Element) => {
  return Schema.Array(element).check(Schema.isMaxLength(MOST_ELEMENTS));
};

/**
 * The drawings of a command, one at least.
 */
export const drawingsOf = <Drawing extends Schema.Top>(drawing: Drawing) => {
  return Schema.Array(drawing).check(Schema.isMinLength(1), Schema.isMaxLength(MOST_DRAWINGS));
};

/**
 * What a use changes in the layers it shows.
 */
export const overridesOf = <Override extends Schema.Top>(override: Override) => {
  return Schema.Array(override).check(Schema.isMaxLength(MOST_OVERRIDES));
};

/**
 * The uses of a command: as many as there are panels at most.
 */
export const usesOf = <Use extends Schema.Top>(use: Use) => {
  return Schema.Array(use).check(Schema.isMaxLength(PANEL_COUNT));
};
