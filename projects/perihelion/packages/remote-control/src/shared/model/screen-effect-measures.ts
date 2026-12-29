// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { spanning } from '#src/shared/model/channel-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * How wide the blocks of `pixelate` are, picture units, 0.01 to 1.
 */
export const BlockSize = Schema.Finite.check(between(0.01, 1)).pipe(Schema.brand('BlockSize'));

/**
 * How far `twirl` turns the centre, degrees, -720 to 720.
 */
export const TwirlDegrees = Schema.Finite.check(between(-720, 720)).pipe(Schema.brand('TwirlDegrees'));

/**
 * How far the forms of `twirl` and `warp` reach, picture units, 0.05 to 4.
 */
export const EffectReach = Schema.Finite.check(between(0.05, 4)).pipe(Schema.brand('EffectReach'));

/**
 * How far `warp` moves a place, 0 to 2.
 */
export const WarpAmount = Schema.Finite.check(between(0, 2)).pipe(Schema.brand('WarpAmount'));

/**
 * How far `glitch` throws a slice at most, picture units, 0 to 4.
 */
export const GlitchAmount = Schema.Finite.check(between(0, 4)).pipe(Schema.brand('GlitchAmount'));

/**
 * How large the slices of `glitch` are, picture units, 0.01 to 2: the
 * thick ones are three times as wide, the thin ones half as wide.
 */
export const SliceSize = Schema.Finite.check(between(0.01, 2)).pipe(Schema.brand('SliceSize'));

/**
 * How far `zoom-pulse` pushes the picture forward, a share of its size, 0 to 4.
 */
export const PulseAmount = Schema.Finite.check(between(0, 4)).pipe(Schema.brand('PulseAmount'));

/**
 * A turn of the colour wheel or a direction, degrees, -360 to 360.
 */
export const EffectDegrees = Schema.Finite.check(between(-360, 360)).pipe(Schema.brand('EffectDegrees'));

/**
 * Into how many steps `posterise` cuts light, 1 to 64.
 */
export const LightSteps = Schema.Int.check(between(1, 64)).pipe(Schema.brand('LightSteps'));

/**
 * How many pictures `echo` lays over one another, 2 to 8.
 */
export const EchoCount = Schema.Int.check(between(2, 8)).pipe(Schema.brand('EchoCount'));

/**
 * The blocks of `pixelate`.
 */
export const BLOCK_SIZE = spanning(BlockSize, 0.99);

/**
 * The turn of `twirl`.
 */
export const TWIRL_AMOUNT = spanning(TwirlDegrees, 1440);

/**
 * The forms of `twirl` and `warp`.
 */
export const EFFECT_REACH = spanning(EffectReach, 3.95);

/**
 * The strength of `warp`.
 */
export const WARP_AMOUNT = spanning(WarpAmount, 2);

/**
 * The strength of `glitch`.
 */
export const GLITCH_AMOUNT = spanning(GlitchAmount, 4);

/**
 * The slices of `glitch`.
 */
export const SLICE_SIZE = spanning(SliceSize, 1.99);

/**
 * The strength of `zoom-pulse`.
 */
export const PULSE_AMOUNT = spanning(PulseAmount, 4);

/**
 * The turn of `hue-shift` and the directions of `glitch` and `split`.
 */
export const EFFECT_ANGLE = spanning(EffectDegrees, 720);
