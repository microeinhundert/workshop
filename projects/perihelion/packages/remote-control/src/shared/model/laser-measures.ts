// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { between } from '#src/shared/model/measure-range.ts';

/**
 * How many separate beams a laser's figure is drawn as, 1 to 48, or 0 to scan it whole.
 */
export const LaserBeamCount = Schema.Int.check(between(0, 48)).pipe(Schema.brand('LaserBeamCount'));

/**
 * Where the centre of a laser's figure lies in the scan field, degrees off
 * the projector's axis, -25 to 25: positive to the audience's right, or up.
 */
export const ScanOffset = Schema.Finite.check(between(-25, 25)).pipe(Schema.brand('ScanOffset'));

/**
 * The width or the height of a laser's figure, degrees of the scan field, 0 to 50.
 */
export const ScanSize = Schema.Finite.check(between(0, 50)).pipe(Schema.brand('ScanSize'));
