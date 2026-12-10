import type { FrontendAssets } from '#src/app/http/frontend-assets.ts';
import { AssetRoute } from '#src/shared/model/routes/server-route.ts';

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
  return versionedHref(AssetRoute.print(AssetRoute.Hydrate()), assets);
};

/**
 * The content-hashed URL of the stylesheet every page links.
 */
export const stylesheetHref = (assets: FrontendAssets) => {
  return AssetRoute.print(
    AssetRoute.File({
      params: {
        '*': assets.stylesheet,
      },
    }),
  );
};
