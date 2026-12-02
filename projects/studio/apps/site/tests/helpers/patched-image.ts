import { Router } from '@effect/ui';

import type { ViewerRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * The patch of the search of `route` that names `image` in place of the image it names, if any, as a page with a
 * viewer runs it (`namedImage`): replacing the history entry, without scrolling.
 */
export const patchedImage = (route: ViewerRoute, image: string | undefined) => {
  return Router.PatchSearch.make({
    history: 'replace',
    patch: {
      image,
    },
    route,
    scroll: false,
  });
};
