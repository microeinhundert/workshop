/**
 * The build-time values the defines of `studioDevTools` (`@studio/vite-plugins`) replace in the Worker and the browser
 * bundle.
 */
interface ImportMetaEnv {
  /**
   * Whether the Effect UI DevTools run, `'true'` under `vp dev` with the DevTools on only: a string, as Vitest serves
   * these values.
   */
  readonly STUDIO_DEVTOOLS: 'false' | 'true';

  /**
   * The DevTools server's URL.
   */
  readonly STUDIO_DEVTOOLS_SERVER: string;
}

/**
 * The `import.meta` of a module Vite builds, whose `env` carries the build-time values.
 */
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
