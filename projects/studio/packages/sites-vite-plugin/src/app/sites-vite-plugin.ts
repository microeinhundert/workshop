import type { Plugin } from 'vite-plus';

import { hostingManifestPlugin } from '#src/app/vite/hosting-manifest-plugin.ts';
import { localSignInPlugin } from '#src/app/vite/local-sign-in-plugin.ts';

/**
 * The ChatGPT Sites plugins: emulated ChatGPT sign-in for loopback requests during `vp dev`, and the hosting manifest
 * in the output of `vp build`.
 */
export const sitesVitePlugin = (): readonly Plugin[] => {
  return [localSignInPlugin(), hostingManifestPlugin()];
};

export { LOCAL_SIGN_IN_COOKIE } from '#src/features/sign-in/lib/sign-in-cookie.ts';

export { signInPathTo } from '#src/features/sign-in/model/auth-routes.ts';
