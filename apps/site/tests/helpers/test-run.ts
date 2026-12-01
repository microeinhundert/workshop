import { inject } from '@effect/vitest';

declare module 'vitest' {
  /**
   * The switches of the test run that `test.provide` in `vite.config.ts` hands to every test file.
   */
  export interface ProvidedContext {
    /**
     * Whether this is the run of `npm run test:coverage`, which instruments every module of src/ and so runs slower.
     */
    readonly coverage: boolean;
  }
}

/**
 * Whether this run measures coverage. Switches of the test run reach tests only through this module's `inject`: a test
 * cannot read a `Config` at module scope (`studio/no-module-scope-run`), and `import.meta.env` holds the build-time
 * defines only (`src/app/import-meta-env.d.ts`).
 */
export const UNDER_COVERAGE = inject('coverage');
