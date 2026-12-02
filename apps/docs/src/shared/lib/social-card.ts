import sharp from 'sharp';
import { SOCIAL_CARD_SVG } from 'virtual:docs-site';

/**
 * The social card rasterized to PNG, which link previews read (few of them read SVG).
 */
export const socialCardPng = () => {
  const image = sharp(new TextEncoder().encode(SOCIAL_CARD_SVG)).png();

  return image.toBuffer();
};
