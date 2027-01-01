import type { Typesetter } from '#src/features/map/lib/typesetter.ts';
import type { Look } from '#src/features/map/model/look.ts';

/**
 * What a part of an image is drawn with, and the room it has.
 */
export interface Frame {
  /**
   * Whether the image shows what the component shows at a press.
   */
  readonly isOpen: boolean;
  readonly look: Look;
  readonly typesetter: Typesetter;
  readonly width: number;
}

/**
 * The same with less room.
 */
export const narrower = (frame: Frame, by: number): Frame => {
  return {
    ...frame,
    width: frame.width - by,
  };
};
