/**
 * Turns on Node's compile cache for the bundle whose bin has the given URL (`import.meta.url`) and returns the real
 * path of the bundle's folder. A warm run then reuses the compiled bundle and a type-stripped `<tool>.config.ts`
 * instead of compiling them on every call. The cache lives in `node_modules/.cache/<tool>/compile-cache` of the
 * package that holds the bundle (the nearest folder above the bin's own that has a `package.json`: `dist/..` for
 * the bundle, `src/app/../..` for the source bin, where `find-cache-dir` and the build tools keep theirs), never in
 * the bundle's folder, whose files a build writes and a task cache keeps, never in `src/`, and never in the
 * temporary folder every Node on the machine shares, where it only grew; a `NODE_COMPILE_CACHE` the process starts
 * with wins. A cache Node cannot write, as in a read-only install, is left off without a failure.
 *
 * The cache must be on before the program's modules load, so the bin calls this once its
 * supported-environment check has passed and then imports its program dynamically. Like that check, this
 * module imports nothing: it reaches `node:module` and `node:fs` through `process.getBuiltinModule`,
 * since an old Node fails to link a static import of an export it lacks before any code runs.
 */
export const enableCompileCache = (binUrl: string, tool: string) => {
  const fileSystem = globalThis.process.getBuiltinModule('node:fs');
  const path = globalThis.process.getBuiltinModule('node:path');
  const folder = fileSystem.realpathSync(new URL('.', binUrl));

  // The nearest package root above the bin; a bin outside any package keeps its folder's parent.
  let root = path.dirname(folder);

  for (let candidate = folder; path.dirname(candidate) !== candidate; candidate = path.dirname(candidate)) {
    if (fileSystem.existsSync(path.join(candidate, 'package.json'))) {
      root = candidate;
      break;
    }
  }

  globalThis.process.getBuiltinModule('node:module').enableCompileCache(path.join(root, 'node_modules', '.cache', tool, 'compile-cache'));

  return folder;
};
