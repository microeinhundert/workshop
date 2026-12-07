/**
 * Turns on Node's compile cache for the bundle whose bin has the given URL (`import.meta.url`) and returns the real path
 * of the bundle's folder. A warm run then reuses the compiled bundle and a type-stripped `<tool>.config.ts` instead of
 * compiling them on every call. The cache lives in `node_modules/.cache/<tool>/compile-cache` of the package that holds
 * the bundle (the bundle folder's parent, where `find-cache-dir` and the build tools keep theirs), never in the bundle's
 * folder, whose files a build writes and turbo caches, and never in the temporary folder every Node on the machine
 * shares, where it only grew; a `NODE_COMPILE_CACHE` the process starts with wins. A cache Node cannot write, as in a
 * read-only install, is left off without a failure.
 *
 * The cache must be on before the program's modules load, so the bin calls this once its supported-environment check
 * has passed and then imports its program dynamically. Like that check, this module imports nothing: it reaches
 * `node:module` and `node:fs` through `process.getBuiltinModule`, since an old Node fails to link a static import of an
 * export it lacks before any code runs.
 */
export const enableCompileCache = (binUrl: string, tool: string) => {
  const folder = globalThis.process.getBuiltinModule('node:fs').realpathSync(new URL('.', binUrl));

  globalThis.process.getBuiltinModule('node:module').enableCompileCache(`${folder}/../node_modules/.cache/${tool}/compile-cache`);

  return folder;
};
