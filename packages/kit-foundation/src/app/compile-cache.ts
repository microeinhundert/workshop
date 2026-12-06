/**
 * The folder, beside a bundle's chunks, that holds Node's compile cache of the tool's install.
 */
export const COMPILE_CACHE_FOLDER = '.compile-cache';

/**
 * Turns on Node's compile cache for the bundle whose bin has the given URL (`import.meta.url`) and returns the real path
 * of the bundle's folder. A warm run then reuses the compiled bundle and a type-stripped `<tool>.config.ts` instead of
 * compiling them on every call. The cache lives in {@link COMPILE_CACHE_FOLDER} beside the bundle's chunks, one per
 * installed tool, which the next build clears, never in the temporary folder every Node on the machine shares, where it
 * only grew; a `NODE_COMPILE_CACHE` the process starts with wins. A cache Node cannot write, as in a read-only install,
 * is left off without a failure.
 *
 * The cache must be on before the program's modules load, so the bin calls this once its supported-environment check
 * has passed and then imports its program dynamically. Like that check, this module imports nothing: it reaches
 * `node:module` and `node:fs` through `process.getBuiltinModule`, since an old Node fails to link a static import of an
 * export it lacks before any code runs.
 */
export const enableCompileCache = (binUrl: string) => {
  const folder = globalThis.process.getBuiltinModule('node:fs').realpathSync(new URL('.', binUrl));

  globalThis.process.getBuiltinModule('node:module').enableCompileCache(`${folder}/${COMPILE_CACHE_FOLDER}`);

  return folder;
};
