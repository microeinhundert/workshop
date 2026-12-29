// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Degrees, Level } from '#src/shared/model/desk-measures.ts';
import { AnimationRotationSpeed, BeamDegrees, BladeAngle, ColourWheelSlot, FocusDistance, FramingRotation, GoboRotationSpeed, GoboWheelSpeed, PanDegrees, PrismRotationSpeed, StaticGoboSlot, StrobeRate, TiltDegrees } from '#src/shared/model/head-measures.ts';
import { ScanOffset, ScanSize } from '#src/shared/model/laser-measures.ts';
import { between } from '#src/shared/model/measure-range.ts';

/**
 * What a step of a swing adds to a channel, in the channel's unit.
 */
export type Swing = number;

/**
 * What a channel of numbers takes, and what a step of a swing
 * adds to it: the channel's whole range at most, either way.
 */
export interface SwungMeasure<Measure extends Schema.Top> {
  readonly measure: Measure;
  readonly swing: Schema.Codec<Swing>;
}

/**
 * A measure whose lowest and highest value lie so far apart.
 */
export const spanning = <Measure extends Schema.Top>(measure: Measure, span: number): SwungMeasure<Measure> => {
  return {
    measure,
    swing: Schema.Finite.check(between(-span, span)),
  };
};

/**
 * An angle in degrees, any value either way.
 */
export const ANGLE: SwungMeasure<typeof Degrees> = {
  measure: Degrees,
  swing: Schema.Finite,
};

/**
 * The animation wheel’s rotation.
 */
export const ANIMATION_SPEED = spanning(AnimationRotationSpeed, 720);

/**
 * A head’s zoom.
 */
export const BEAM = spanning(BeamDegrees, 50);

/**
 * A framing blade’s angle.
 */
export const BLADE = spanning(BladeAngle, 60);

/**
 * The colour wheel’s position.
 */
export const COLOUR_WHEEL = spanning(ColourWheelSlot, 5);

/**
 * The distance of focus.
 */
export const FOCUS = spanning(FocusDistance, 98);

/**
 * The framing module’s rotation.
 */
export const FRAMING = spanning(FramingRotation, 120);

/**
 * The rotating gobo’s rotation.
 */
export const GOBO_SPEED = spanning(GoboRotationSpeed, 1200);

/**
 * The static gobo wheel’s rotation.
 */
export const GOBO_WHEEL_SPEED = spanning(GoboWheelSpeed, 20);

/**
 * A level.
 */
export const LEVEL = spanning(Level, 1);

/**
 * A head’s pan.
 */
export const PAN = spanning(PanDegrees, 540);

/**
 * The prism’s rotation.
 */
export const PRISM_SPEED = spanning(PrismRotationSpeed, 1200);

/**
 * Where a laser’s figure lies.
 */
export const SCAN_OFFSET = spanning(ScanOffset, 50);

/**
 * A side of a laser’s figure.
 */
export const SCAN_SIZE = spanning(ScanSize, 50);

/**
 * The static gobo wheel’s position.
 */
export const STATIC_GOBO = spanning(StaticGoboSlot, 6);

/**
 * A head’s strobe rate.
 */
export const STROBE_RATE = spanning(StrobeRate, 20);

/**
 * A head’s tilt.
 */
export const TILT = spanning(TiltDegrees, 180);
