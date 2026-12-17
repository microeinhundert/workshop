import { inject } from '@effect/vitest';

/**
 * The environment a test gives a bin it spawns, so the run's own compile-cache folder (`compile-cache-isolation.ts`)
 * holds its cache, and neither a disabled cache nor a coverage run of the test's process reaches it.
 */
export const spawnedBinEnv = () => {
  return {
    NODE_COMPILE_CACHE: inject('compileCache'),
    NODE_DISABLE_COMPILE_CACHE: undefined,
    NODE_V8_COVERAGE: undefined,
  };
};
