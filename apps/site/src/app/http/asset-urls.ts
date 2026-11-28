import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { studioRoutes } from '#src/shared/routes/studio-routes.ts';

/**
 * The URL of a script pinned to the deployed version.
 */
const versionedHref = (href: string, assets: FrontendAssets) => {
  return `${href}?v=${assets.version}`;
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
