import type { PluginOption } from 'vite-plus';

import { hostingManifestPlugin } from '#src/app/vite/hosting-manifest-plugin.ts';
import { localSignInPlugin } from '#src/app/vite/local-sign-in-plugin.ts';

/**
 * The ChatGPT Sites plugins: emulated ChatGPT sign-in for loopback requests during `vp dev`, and the hosting manifest
 * in the output of `vp build`.
 */
export const sites = (): PluginOption => {
  return [localSignInPlugin(), hostingManifestPlugin()];
};
