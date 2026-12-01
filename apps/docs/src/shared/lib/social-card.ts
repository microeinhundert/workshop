import sharp from 'sharp';

import { SOCIAL_CARD_SVG } from '#src/shared/model/social-card.ts';

/**
 * The social card rasterized to PNG, which link previews read (few of them read SVG).
 */
export const socialCardPng = () => {
  const image = sharp(new TextEncoder().encode(SOCIAL_CARD_SVG)).png();

  return image.toBuffer();
};
