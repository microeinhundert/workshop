import { patchCssModules } from 'vite-css-modules';
import type { CSSOptions, Plugin } from 'vite-plus';

/**
 * How every build scopes CSS module class names: the local name and a hash of the module's root-relative path. The
 * Worker, the browser bundle and the tests share it, so the class a server render writes is the class the stylesheet
 * and the hydrated components use.
 */
export const STUDIO_CSS: CSSOptions = {
  modules: {
    generateScopedName: '[local]_[hash:6]',
  },
};

/**
 * Compiles CSS modules inside Vite's module graph and writes a `<name>.module.css.d.ts` beside each one, typing its
 * default export with exactly the classes the module declares.
 */
export const studioCssModules = (): Plugin => {
  return patchCssModules({
    exportMode: 'default',
    generateSourceTypes: true,
  });
};
