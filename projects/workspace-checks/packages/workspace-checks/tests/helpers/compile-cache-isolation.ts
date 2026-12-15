import { compileCacheSetup } from '@microeinhundert/test-kit/compile-cache-setup';

/**
 * The prefix of the run's compile-cache folder in the temporary folder.
 */
export const COMPILE_CACHE_PREFIX = 'workspace-checks-test-compile-cache-';

/**
 * Vitest's global setup (`globalSetup` in the package's test settings): the run's own compile-cache folder, handed to
 * the tests as `compileCache` (`compileCacheSetup` of `@microeinhundert/test-kit/compile-cache-setup`).
 */
export const setup = compileCacheSetup(COMPILE_CACHE_PREFIX);
