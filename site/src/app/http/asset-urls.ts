import { Effect } from 'effect';

import type { FrontendAssets } from '@/app/http/frontend-assets';
import { OperationError } from '@/shared/model/studio-failures';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { STUDIO_CLIENT_SOURCE } from '@/shared/ui/client-entry';

/**
 * The URL of a script pinned to the deployed version.
 */
const versionedHref = (href: string, assets: FrontendAssets) => {
  return `${href}?v=${assets.version}`;
};

/**
 * Resolves the Studio client module to the deployed, versioned Studio script; other sources are not bundled.
 */
const studioScriptEntry = Effect.fnUntraced(function* (assets: FrontendAssets, source: string) {
  if (source !== STUDIO_CLIENT_SOURCE) {
    return yield* OperationError.make({ message: 'Studio has no bundled script for this client entry' });
  }

  return { href: versionedHref(studioRoutes.assets.script.href(), assets), importMap: { imports: {} }, preloads: [] };
});

/**
 * The script entries `render()` resolves hydrated components through: every client entry lives in the Studio script.
 */
export const studioScripts = (assets: FrontendAssets) => {
  return {
    getScriptEntry: (source: string) => {
      return Effect.runPromise(studioScriptEntry(assets, source));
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
 * The content-hashed URL of the stylesheet every page links.
 */
export const stylesheetHref = (assets: FrontendAssets) => {
  return studioRoutes.assets.file.href({ file: assets.stylesheet });
};
