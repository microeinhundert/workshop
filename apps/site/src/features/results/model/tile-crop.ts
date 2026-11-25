import { Number } from 'effect';

import type { Dimensions } from '#src/shared/model/images.ts';

/**
 * The centered 4:5 region of an image that tile previews show.
 */
export const tileCrop = (size: Dimensions) => {
  const width = Number.min(size.width, Math.floor((size.height * 4) / 5));
  const height = Number.min(size.height, Math.floor((width * 5) / 4));

  return {
    height,
    width,
    x: Math.floor((size.width - width) / 2),
    y: Math.floor((size.height - height) / 2),
  };
};
