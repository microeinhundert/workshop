#!/usr/bin/env node
import { enableCompileCache } from '@microeinhundert/kit-foundation/compile-cache';
import { loadFailureText } from '@microeinhundert/kit-foundation/load-failure';
import { unsupportedEnvironment } from '@microeinhundert/kit-foundation/supported-environment';

import { SUPPORTED_ENVIRONMENT } from '#src/app/supported-environment.ts';

/**
 * The bin `release-kit`. It first checks that release-kit runs on this platform and Node version (macOS or Linux, Node
 * 26 or newer, as the manifest's `os` and `engines.node` say) and, where it does not, says what it needs and what it
 * found before it loads anything else: of the four modules it imports statically, `compile-cache`, `load-failure` and
 * `supported-environment` of kit-foundation import nothing and release-kit's own `supported-environment` imports only a
 * type of the last, which is erased, so an old Node neither fails to link the bin nor parses the bundle. It then
 * turns on Node's compile cache (`enableCompileCache` of `@microeinhundert/kit-foundation/compile-cache`, in
 * `node_modules/.cache/release-kit/compile-cache` of the package that holds the bundle), so a warm run reuses the
 * compiled bundle and the type-stripped `release.config.ts`, and only then loads the command line (`src/app/cli.ts`),
 * dynamically and without a top-level `await`, which would turn off the build's chunk optimizations.
 */
const refusal = unsupportedEnvironment(SUPPORTED_ENVIRONMENT, globalThis.process.platform, globalThis.process.versions.node);

/**
 * Says that the command line could not be loaded, why and the build to run, and ends the process with 1, as every
 * failure of release-kit does, rather than with Node's own 1 and a stack trace for an unhandled rejection.
 */
const reportUnloadable = (cause: unknown): void => {
  globalThis.process.stderr.write(`release-kit could not load its command line: ${loadFailureText(cause)}\nFix: Run \`npm run build -w @microeinhundert/release-kit\` and run the command again.\n`);
  globalThis.process.exitCode = 1;
};

if (refusal === undefined) {
  enableCompileCache(import.meta.url, 'release-kit');
  // Not awaited: a chunk that cannot be loaded (a build stopped half-way) is reported by `reportUnloadable`.
  import('#src/app/cli.ts').catch(reportUnloadable);
} else {
  globalThis.process.stderr.write(refusal);
  globalThis.process.exitCode = 2;
}
