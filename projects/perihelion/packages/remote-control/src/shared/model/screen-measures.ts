// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { DeskName } from '#src/shared/model/desk-name.ts';
import { between, betweenOrOff, upToLength } from '#src/shared/model/measure-range.ts';
import { LONGEST_ELEMENT_ID, MOST_SVG_CHARACTERS } from '#src/shared/model/screen-lists.ts';
import { MOST_BEATS } from '#src/shared/model/show-limits.ts';

/**
 * The name of a layer of a picture, which no other layer of its stack has.
 */
export const LayerName = DeskName.pipe(Schema.brand('LayerName'));

/**
 * The name of a layer of a picture.
 */
export type LayerName = typeof LayerName.Type;

/**
 * The name of a screen preset.
 */
export const ScreenPresetName = DeskName.pipe(Schema.brand('ScreenPresetName'));

/**
 * The name of a screen preset.
 */
export type ScreenPresetName = typeof ScreenPresetName.Type;

/**
 * The name of a drawing for the screens.
 */
export const DrawingName = DeskName.pipe(Schema.brand('DrawingName'));

/**
 * The name of a drawing for the screens.
 */
export type DrawingName = typeof DrawingName.Type;

/**
 * The `id` of an element of a drawing, letter for letter as its SVG has it, 1 to 128 characters.
 */
export const ElementId = Schema.String.check(upToLength(LONGEST_ELEMENT_ID)).pipe(Schema.brand('ElementId'));

/**
 * The `id` of an element of a drawing.
 */
export type ElementId = typeof ElementId.Type;

/**
 * The text of an SVG, 1 to 262,144 characters.
 */
export const SvgText = Schema.String.check(upToLength(MOST_SVG_CHARACTERS)).pipe(Schema.brand('SvgText'));

/**
 * The text of an SVG.
 */
export type SvgText = typeof SvgText.Type;

/**
 * How wide the edge of a drawing's surfaces is drawn, LEDs, 0 to 20.
 */
export const OutlineWidth = Schema.Finite.check(between(0, 20)).pipe(Schema.brand('OutlineWidth'));

/**
 * Where the edge that uncovers a drawing moves, degrees, counter-clockwise from the right, -360 to 360.
 */
export const RevealDegrees = Schema.Finite.check(between(-360, 360)).pipe(Schema.brand('RevealDegrees'));

/**
 * How long one cycle takes, beats, 0.25 to 4500, or 0 for one that stands still.
 */
export const CycleBeats = betweenOrOff(Schema.Finite, 0.25, MOST_BEATS).pipe(Schema.brand('CycleBeats'));

/**
 * Which of the variations of a drawing or an effect, 0 to 65535.
 */
export const VariationSeed = Schema.Int.check(between(0, 65_535)).pipe(Schema.brand('VariationSeed'));

/**
 * How far ahead a layer is in its cycle, degrees, -360 to 360.
 */
export const CycleDegrees = Schema.Finite.check(between(-360, 360)).pipe(Schema.brand('CycleDegrees'));

/**
 * How many forms a layer draws, 1 to 64.
 */
export const FormCount = Schema.Int.check(between(1, 64)).pipe(Schema.brand('FormCount'));

/**
 * How many octaves of noise a layer has, 1 to 5.
 */
export const NoiseOctaves = Schema.Int.check(between(1, 5)).pipe(Schema.brand('NoiseOctaves'));

/**
 * How far noise bends a layer, 0 to 2.
 */
export const NoiseBend = Schema.Finite.check(between(0, 2)).pipe(Schema.brand('NoiseBend'));

/**
 * The power a layer's light is raised to, 0.25 to 8.
 */
export const LightPower = Schema.Finite.check(between(0.25, 8)).pipe(Schema.brand('LightPower'));

/**
 * A place in a picture, picture units from its frame's centre, -4 to 4; a unit is half the frame's height.
 */
export const PictureUnits = Schema.Finite.check(between(-4, 4)).pipe(Schema.brand('PictureUnits'));

/**
 * How large a layer is, a multiple of its size as drawn, 0.05 to 20.
 */
export const PictureScale = Schema.Finite.check(between(0.05, 20)).pipe(Schema.brand('PictureScale'));

/**
 * How much wider than high a layer is drawn, 0.1 to 10.
 */
export const PictureStretch = Schema.Finite.check(between(0.1, 10)).pipe(Schema.brand('PictureStretch'));

/**
 * How far a layer is turned, degrees counter-clockwise, -3600 to 3600.
 */
export const PictureTurn = Schema.Finite.check(between(-3600, 3600)).pipe(Schema.brand('PictureTurn'));

/**
 * How many times a layer stands beside itself, 1 to 16.
 */
export const RepeatCount = Schema.Int.check(between(1, 16)).pipe(Schema.brand('RepeatCount'));

/**
 * How many segments a layer is folded into, 2 to 24, or 0 for none.
 */
export const SegmentCount = betweenOrOff(Schema.Int, 2, 24).pipe(Schema.brand('SegmentCount'));
