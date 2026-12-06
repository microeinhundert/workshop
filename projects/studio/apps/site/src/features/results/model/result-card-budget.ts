import { ByteSize } from 'effect';

/**
 * Largest encoded preview one image of a group's card carries, before base64 expansion.
 */
export const MAX_CARD_PREVIEW_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(96));

/**
 * Largest encoded preview the one image of a single result carries, before base64 expansion: the image fills the card,
 * so a detailed picture keeps its sharpness on a dense phone screen.
 */
export const MAX_SINGLE_CARD_PREVIEW_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(256));

/**
 * Most encoded preview bytes one tool result carries across all its images, before base64 expansion; images after the
 * budget is spent show no picture and keep their buttons.
 */
export const MAX_CARD_PREVIEW_TOTAL_BYTES = ByteSize.toNumberUnsafe(ByteSize.kibibytes(384));

/**
 * How a card reads the preview of each of its images.
 */
export interface CardPreviewPlan {
  /**
   * The largest size in bytes a preview may have for its width to be taken.
   */
  readonly maxBytes: number;
  /**
   * The tile widths to try, largest first, each one taken only when its preview is no larger than the byte limit.
   */
  readonly widths: readonly number[];
}

/**
 * The plan of a single result: its one image fills the card, so the dense-screen tile is tried first and the plain one
 * when a detailed picture is over the cap.
 */
const SINGLE_CARD_PLAN: CardPreviewPlan = {
  maxBytes: MAX_SINGLE_CARD_PREVIEW_BYTES,
  widths: [640, 320],
};

/**
 * The plan of a group's grid, whose small tiles take the plain tile.
 */
const GROUP_CARD_PLAN: CardPreviewPlan = {
  maxBytes: MAX_CARD_PREVIEW_BYTES,
  widths: [320],
};

/**
 * The preview plan of a card of `count` images.
 */
export const cardPreviewPlan = (count: number) => {
  if (count === 1) {
    return SINGLE_CARD_PLAN;
  }

  return GROUP_CARD_PLAN;
};
