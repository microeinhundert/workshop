/**
 * The build-time values the defines of `studioDevToolsPlugin` and `studioClockPlugin`
 * (`@microeinhundert/studio-vite-plugins`) replace in the Worker and the browser bundle.
 */
interface ImportMetaEnv {
  /**
   * The ISO 8601 instant the Worker's clock starts at under `vp dev` with `STUDIO_CLOCK_START` set, `''` in every
   * other run, builds included.
   */
  readonly STUDIO_CLOCK_START: string;

  /**
   * Whether the Effect UI DevTools run, `'true'` under `vp dev` with the DevTools on only: a string, as Vitest serves
   * these values.
   */
  readonly STUDIO_DEVTOOLS: 'false' | 'true';

  /**
   * The DevTools server's URL.
   */
  readonly STUDIO_DEVTOOLS_SERVER: string;

  /**
   * The ISO 8601 instant at which `vp dev` started with `STUDIO_CLOCK_START` set, the instant the Worker's clock reads
   * the start at; `''` in every other run, builds included.
   */
  readonly STUDIO_SERVER_STARTED_AT: string;
}

/**
 * The `import.meta` of a module Vite builds.
 */
interface ImportMeta {
  /**
   * The build-time values it carries.
   */
  readonly env: ImportMetaEnv;
}
