import { Effect } from 'effect';

import { socialCardPng } from '#src/shared/lib/social-card.ts';

/**
 * `social-card.png`: the image a link preview of any page shows (`og:image`), prerendered to a static file.
 */
export const loader = (): Promise<Response> => {
  return socialCardPng.pipe(
    Effect.map((png) => {
      return new Response(new Uint8Array(png), {
        headers: {
          'content-type': 'image/png',
        },
      });
    }),
    Effect.runPromise,
  );
};
