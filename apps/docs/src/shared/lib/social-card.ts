import { Cause, Effect } from 'effect';
import sharp from 'sharp';

import { SOCIAL_CARD_SVG } from '#src/shared/model/social-card.ts';

/**
 * The social card rasterized to PNG, which link previews read (few of them read SVG). A failure is a defect of the
 * build, reported as one.
 */
export const socialCardPng = Effect.suspend(() => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      const image = sharp(new TextEncoder().encode(SOCIAL_CARD_SVG)).png();

      return image.toBuffer();
    },
  }).pipe(Effect.catch(Effect.failCause));
});
