#!/usr/bin/env node
import { enableCompileCache } from '@microeinhundert/kit-foundation/compile-cache';
import { loadFailureText } from '@microeinhundert/kit-foundation/load-failure';

import { bundleResolution, retiredChunkLoading } from '#src/app/bundle-resolution.ts';
import { environmentRefusal } from '#src/app/supported-environment.ts';

/**
 * The bin `harness-kit`. It first checks that the kit runs on this platform and Node version (`environmentRefusal`,
 * `src/app/supported-environment.ts`) and, where it does not, answers with what the kit needs and what it found before
 * it loads anything else. Every module the bin imports loads nothing but Node's own code at run time: `compile-cache`,
 * `load-failure` and `supported-environment` of kit-foundation import nothing, the kit's own `supported-environment`
 * imports only the last of them, and `bundleResolution` imports only a type of `node:module`, which is erased. So an
 * old Node neither fails to link the bin nor parses the bundle. Node's own `node:module` is reached through
 * `process.getBuiltinModule` once the check has passed, since a static import of an export an old Node lacks fails
 * before any code runs.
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
 * every module a rule chunk shares with the hook path into a chunk of its own that every hook call loads
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-hook-call-loads-only-what-answering-it-needs). A program
 * that fails to load rejects the import, which `reportUnloadable` reports, with the build to run, ending with 2 like
 * every other failure of the kit, where Node's own end for an unhandled rejection is 1.
 *
 * Before the program, it registers its resolution of the bundle's chunks (`bundleResolution`) and its loading of a
 * chunk a rebuild replaced while it ran, from the retired chunks beside the bundle (`retiredChunkLoading`,
 * projects/harness-kit/packages/harness-kit/docs/bin.md#a-rebuild-leaves-a-running-hook-its-chunks).
 */
const refusal = environmentRefusal(globalThis.process.argv.slice(2), globalThis.process.platform, globalThis.process.versions.node);

/**
 * Says that the command line could not be loaded, why, that a rebuild running at the same moment can cause it and the
 * build to run, and ends the process with 2, as every failure of the kit does, rather than with Node's 1 for an
 * unhandled rejection.
 */
const reportUnloadable = (cause: unknown): void => {
  globalThis.process.stderr.write(
    `harness-kit could not load its command line: ${loadFailureText(cause)}\nFix: A rebuild of the kit that runs at the same moment can cause this: run the command again in a moment, and if it fails again, run \`npm run build -w @microeinhundert/harness-kit\` and run the command again.\n`,
  );
  globalThis.process.exitCode = 2;
};

if (refusal === undefined) {
  const folder = enableCompileCache(import.meta.url, 'harness-kit');
  const bundle = globalThis.process.getBuiltinModule('node:url').pathToFileURL(folder);

  globalThis.process.getBuiltinModule('node:module').registerHooks({
    load: retiredChunkLoading(`${bundle.href}/`),
    resolve: bundleResolution(`${bundle.href}/`),
  });

  // Not awaited: a chunk that cannot be loaded (a build stopped half-way) is reported by `reportUnloadable`.
  import('#src/app/cli.ts').catch(reportUnloadable);
} else {
  globalThis.process[refusal.stream].write(refusal.text);
  globalThis.process.exitCode = refusal.code;
}
