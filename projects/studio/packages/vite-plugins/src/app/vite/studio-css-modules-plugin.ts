import { patchCssModules } from 'vite-css-modules';
import type { Plugin } from 'vite-plus';

/**
 * Compiles CSS modules inside Vite's module graph and writes a `<name>.module.css.d.ts` beside each one, typing its
 * default export with exactly the classes the module declares. The plugin is `vite-css-modules`' own, under its name.
 */
export const studioCssModulesPlugin = (): Plugin => {
  return patchCssModules({
    exportMode: 'default',
    generateSourceTypes: true,
  });
};
