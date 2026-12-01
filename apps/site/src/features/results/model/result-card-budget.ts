import { ByteSize } from 'effect';

/**
 * Largest encoded preview one image of the result card carries, before base64 expansion.
 */
export const MAX_CARD_PREVIEW_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(96));

/**
 * Most encoded preview bytes one tool result carries across all its images, before base64 expansion; images after the
 * budget is spent show no picture and keep their buttons.
 */
export const MAX_CARD_PREVIEW_TOTAL_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(384));

/**
 * The tile preview width, in pixels, of the one image of a single result: the width dense screens draw tiles from.
 */
export const SINGLE_CARD_PREVIEW_WIDTH = 640;

/**
 * The tile preview width, in pixels, of each image of a group's grid.
 */
export const GROUP_CARD_PREVIEW_WIDTH = 320;
