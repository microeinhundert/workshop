import { createController, createRouter } from 'remix/router';

import { formActions } from '@/app/http/form-actions';
import { pageActions } from '@/app/http/page-programs';
import type { FrontendOptions } from '@/app/http/page-runtime';
import { scriptActions } from '@/app/http/script-assets';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Page controllers are the Remix boundary. They resolve data directly from the Effect use cases.
 */
export const createStudioFrontend = (options: FrontendOptions) => {
  const router = createRouter();
  router.map(
    studioRoutes,
    createController(studioRoutes, {
      actions: { ...scriptActions(options), ...pageActions(options), ...formActions(options) },
    }),
  );

  return async (request: Request) => {
    return await router.fetch(request);
  };
};
