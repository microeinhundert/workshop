#!/usr/bin/env node
import { bundleResolution } from '#src/app/bundle-resolution.ts';
import { environmentRefusal } from '#src/app/supported-environment.ts';

/**
 * The folder, beside the bundle's chunks, that holds Node's compile cache of the kit's install.
 */
const COMPILE_CACHE_FOLDER = '.compile-cache';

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
 * {@link COMPILE_CACHE_FOLDER} beside the bundle's chunks, one per installed kit, which the next build clears, never in
 * the temporary folder every Node on the machine shares, where it only grew; a `NODE_COMPILE_CACHE` the process starts
 * with wins, as the tests point it at a folder of their run (`tests/helpers/compile-cache-isolation.ts`). A cache Node
 * cannot write, as in a read-only install, is left off without a failure. The cache must be on before the modules load,
 * so the program is imported dynamically, and without a top-level `await`: one in any module of the bundle turns off
 * `vp pack`'s chunk optimizations, which then splits every module a rule chunk shares with the hook path into a chunk
 * of its own that every hook call loads (docs/bin.md, "A hook call loads only what answering it needs"). A program that fails to load rejects the import, which ends Node with an error, and the hook command's
 * `|| exit 2` blocks the call.
 */
const refusal = environmentRefusal(globalThis.process.argv.slice(2), globalThis.process.platform, globalThis.process.versions.node);

if (refusal === undefined) {
  const nodeModule = globalThis.process.getBuiltinModule('node:module');
  const folder = globalThis.process.getBuiltinModule('node:fs').realpathSync(new URL('.', import.meta.url));
  const bundle = globalThis.process.getBuiltinModule('node:url').pathToFileURL(folder);

  nodeModule.enableCompileCache(`${folder}/${COMPILE_CACHE_FOLDER}`);
  nodeModule.registerHooks({
    resolve: bundleResolution(`${bundle.href}/`),
  });

  void import('#src/app/cli.ts');
} else {
  globalThis.process[refusal.stream].write(refusal.text);
  globalThis.process.exitCode = refusal.code;
}
