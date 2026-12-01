import { Cause, Effect } from 'effect';

import { socialCardPng } from '#src/shared/lib/social-card.ts';

/**
 * `social-card.png`: the image a link preview of any page shows (`og:image`), prerendered to a static file. A failure
 * to rasterize it would be a defect of the build, reported as one.
 */
export const loader = (): Promise<Response> => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: socialCardPng,
  }).pipe(
    Effect.catch(Effect.failCause),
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
