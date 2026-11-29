import siteConfig from '@studio/site/vite.config.ts';
import { Config, Effect } from 'effect';

import { outboundRedirectPlugin } from './src/app/vite/outbound-redirect-plugin.ts';
import { STAND_IN_ORIGIN_VARIABLE } from './src/features/site/model/site-environment.ts';

/**
 * Origin of the stand-in the dev server's Worker reaches instead of the internet, set by the CLI that starts it.
 */
const STAND_IN_ORIGIN = Effect.runSync(Config.String(STAND_IN_ORIGIN_VARIABLE));

/**
 * The Site's own Vite configuration plus the outbound redirect. The Site's `vp dev` loads this file with Node's
 * native loader, so it resolves nothing through Vite and adds no second Vite to the Site's.
 */
const SITE_OVERLAY = {
  ...siteConfig,
  plugins: [...(siteConfig.plugins ?? []), Effect.runSync(outboundRedirectPlugin(STAND_IN_ORIGIN))],
};

export default SITE_OVERLAY;
