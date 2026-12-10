#!/usr/bin/env node
import { enableCompileCache } from '@microeinhundert/kit-foundation/compile-cache';

import { bundleResolution, retiredChunkLoading } from '#src/app/bundle-resolution.ts';
import { environmentRefusal } from '#src/app/supported-environment.ts';

/**
 * The bin `harness-kit`. It first checks that the kit runs on this platform and Node version (`environmentRefusal`,
 * `src/app/supported-environment.ts`) and, where it does not, answers with what the kit needs and what it found before
 * it loads anything else: neither module imports anything more, so an old Node neither fails to link the bin nor parses
 * the bundle. Node's own `node:module` is reached through `process.getBuiltinModule` once the check has passed, since a
 * static import of an export an old Node lacks fails before any code runs.
 *
 * It then turns on Node's compile cache before it loads its program (`src/app/cli.ts`), so a warm hook reuses the
 * compiled bundle and the type-stripped `harness.config.ts` instead of compiling them on every tool call, a large share
 * of a warm hook's startup; `tests/app/cli.startup.test.ts` prints the current figures on every run. The cache lives in
 * `node_modules/.cache/harness-kit/compile-cache` of the package that holds the bundle (`enableCompileCache` of
 * `@microeinhundert/kit-foundation/compile-cache`), one per installed kit and never in `dist/`, whose files a build
 * writes and turbo caches, nor in the temporary folder every Node on the machine shares, where it only grew; a
 * `NODE_COMPILE_CACHE` the process starts with wins, as the tests point it at a folder of their run
 * (`tests/helpers/compile-cache-isolation.ts`). A cache Node cannot write, as in a read-only install, is left off
 * without a failure. The cache must be on before the modules load, so the program is imported dynamically, and without
 * a top-level `await`: one in any module of the bundle turns off `vp pack`'s chunk optimizations, which then splits
 * every module a rule chunk shares with the hook path into a chunk of its own that every hook call loads (docs/bin.md,
 * "A hook call loads only what answering it needs"). A program that fails to load rejects the import, which ends Node
 * with an error, and the hook command's `|| exit 2` blocks the call.
 *
 * Before the program, it registers its resolution of the bundle's chunks (`bundleResolution`) and its loading of a
 * chunk a rebuild replaced while it ran, from the retired chunks beside the bundle (`retiredChunkLoading`, docs/bin.md,
 * "A rebuild leaves a running hook its chunks").
 */
const refusal = environmentRefusal(globalThis.process.argv.slice(2), globalThis.process.platform, globalThis.process.versions.node);

if (refusal === undefined) {
  const folder = enableCompileCache(import.meta.url, 'harness-kit');
  const bundle = globalThis.process.getBuiltinModule('node:url').pathToFileURL(folder);

  globalThis.process.getBuiltinModule('node:module').registerHooks({
    load: retiredChunkLoading(`${bundle.href}/`),
    resolve: bundleResolution(`${bundle.href}/`),
  });

  void import('#src/app/cli.ts');
} else {
  globalThis.process[refusal.stream].write(refusal.text);
  globalThis.process.exitCode = refusal.code;
}
