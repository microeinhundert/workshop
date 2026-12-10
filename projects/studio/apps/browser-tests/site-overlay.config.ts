import siteConfig from '@microeinhundert/studio-site/vite.config.ts';
import { Config, Effect } from 'effect';

import { outboundRedirectPlugin } from './src/app/vite/outbound-redirect-plugin.ts';
import { CACHE_FOLDER_VARIABLE, STAND_IN_ORIGIN_VARIABLE } from './src/features/site/model/site-environment.ts';

/**
 * Origin of the stand-in the dev server's Worker reaches instead of the internet, set by the CLI that starts it.
 */
const STAND_IN_ORIGIN = Effect.runSync(Config.String(STAND_IN_ORIGIN_VARIABLE));

/**
 * Where the dev server keeps its optimized dependencies, set by the CLI that starts it: a folder of the run's own
 * (`freshSiteCache`), or for `serve` one apart from the Site's default `node_modules/.vite` (`sharedSiteCache`), so
 * neither a run beside it nor a Vite run of the Site (`vp test`, `npm run dev`) that re-optimizes its dependencies
 * deletes the files this server loads.
 */
const CACHE_FOLDER = Effect.runSync(Config.String(CACHE_FOLDER_VARIABLE));

/**
 * The Site's own Vite configuration, with a dependency cache of its own, plus the outbound redirect. The Site's
 * `vp dev` loads this file with Node's native loader, so it resolves nothing through Vite and adds no second Vite to
 * the Site's.
 */
const SITE_OVERLAY = {
  ...siteConfig,
  cacheDir: CACHE_FOLDER,
  plugins: [...(siteConfig.plugins ?? []), Effect.runSync(outboundRedirectPlugin(STAND_IN_ORIGIN))],
};

export default SITE_OVERLAY;
