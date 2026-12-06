import type { CSSOptions } from 'vite-plus';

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
