import { Effect } from 'effect';
import sharp from 'sharp';

import type { FlowMapImage } from '#src/features/map/api/flow-map-image.ts';
import { PngNotMade } from '#src/features/map/model/image-failures.ts';

/**
 * The dots per inch at which one pixel of an SVG is one of the PNG.
 */
const SVG_DENSITY = 72;

/**
 * Turns the image of a map into a PNG, with so many pixels for each one of the image.
 */
export const flowMapPng = Effect.fn('flowMapPng')(function* ({ svg }: FlowMapImage, scale: number) {
  return yield* Effect.tryPromise({
    catch: (cause) => {
      return PngNotMade.make({
        cause,
        message: 'The map could not be turned into a PNG',
      });
    },
    try: () => {
      return sharp(new TextEncoder().encode(svg), {
        density: SVG_DENSITY * scale,
      })
        .png()
        .toBuffer();
    },
  });
});
