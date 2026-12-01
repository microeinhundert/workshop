/**
 * The build-time values the defines of `studioDevTools` and `studioClock` (`@studio/vite-plugins`) replace in the
 * Worker and the browser bundle.
 */
interface ImportMetaEnv {
  /**
   * The ISO 8601 instant the Worker's clock starts at under `vp dev` with `STUDIO_CLOCK_START` set, `''` in every
   * other run, builds included.
   */
  readonly STUDIO_CLOCK_START: string;

  /**
   * `'true'` in the test run of `npm run test:coverage`, which instruments every module; unset in every other run.
   */
  readonly STUDIO_COVERAGE?: 'true';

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
 * The `import.meta` of a module Vite builds, whose `env` carries the build-time values.
 */
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
