/**
 * The global setup of a kit whose tests run its bundled bin, `compileCacheSetup`. It has an entry of its own, since its
 * module augments Vitest's `ProvidedContext`, which the main entry (loadable by a browser) may not.
 */
export { compileCacheSetup } from '#src/shared/lib/compile-cache-setup.ts';
