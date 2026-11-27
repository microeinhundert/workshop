import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';
import { STUDIO_CLIENT_SOURCE } from '#src/shared/ui/client-entry.ts';

/**
 * The URL of a script pinned to the deployed version.
 */
const versionedHref = (href: string, assets: FrontendAssets) => {
  return `${href}?v=${assets.version}`;
};

/**
 * The script entries `render()` resolves hydrated components through: the Studio client module resolves to the
 * deployed, versioned Studio script, and any other source is rejected because it is not bundled. The lookup is pure,
 * so it answers Remix's Promise contract directly instead of running an Effect outside the application runtime.
 */
export const studioScripts = (assets: FrontendAssets) => {
  return {
    getScriptEntry: (source: string) => {
      if (source !== STUDIO_CLIENT_SOURCE) {
        return Promise.reject(
          OperationError.make({
            message: 'Studio has no bundled script for this client entry',
          }),
        );
      }

      return Promise.resolve({
        href: versionedHref(studioRoutes.assets.script.href(), assets),
        importMap: {
          imports: {},
        },
        preloads: [],
      });
    },
  };
};

/**
 * The versioned URL of the boot script every page loads.
 */
export const bootHref = (assets: FrontendAssets) => {
  return versionedHref(studioRoutes.assets.boot.href(), assets);
};

/**
 * The versioned URL of the script that hydrates a page Effect UI rendered.
 */
export const hydrateHref = (assets: FrontendAssets) => {
  return versionedHref(studioRoutes.assets.hydrate.href(), assets);
};

/**
 * The content-hashed URL of the stylesheet every page links.
 */
export const stylesheetHref = (assets: FrontendAssets) => {
  return studioRoutes.assets.file.href({
    file: assets.stylesheet,
  });
};
