import { spanning } from '#src/shared/model/channel-measures.ts';
import { CycleDegrees, LightPower, NoiseBend, PictureScale, PictureStretch, PictureTurn, PictureUnits } from '#src/shared/model/screen-measures.ts';

/**
 * How far ahead a layer is in its cycle.
 */
export const CYCLE_PHASE = spanning(CycleDegrees, 720);

/**
 * How far noise bends a layer.
 */
export const DISTORTION = spanning(NoiseBend, 2);

/**
 * The power a layer's light is raised to.
 */
export const CONTRAST = spanning(LightPower, 7.75);

/**
 * A place in a picture, across or up.
 */
export const POSITION = spanning(PictureUnits, 8);

/**
 * How large a layer is.
 */
export const SCALE = spanning(PictureScale, 19.95);

/**
 * How much wider than high a layer is drawn.
 */
export const STRETCH = spanning(PictureStretch, 9.9);

/**
 * How far a layer is turned.
 */
export const ROTATION = spanning(PictureTurn, 7200);
