#!/usr/bin/env node
import { enableCompileCache } from '@microeinhundert/kit-foundation/compile-cache';
import { loadFailureText } from '@microeinhundert/kit-foundation/load-failure';
import { unsupportedEnvironment } from '@microeinhundert/kit-foundation/supported-environment';

import { SUPPORTED_ENVIRONMENT } from '#src/app/supported-environment.ts';

/**
 * The bin `workspace-checks`. It first checks that workspace-checks runs on this platform and Node version (macOS or
 * Linux, Node 26 or newer, as the manifest's `os` and `engines.node` say) and, where it does not, says what it needs
 * and what it found before it loads anything else: of the four modules it imports statically, `compile-cache`,
 * `load-failure` and `supported-environment` of kit-foundation import nothing and workspace-checks' own
 * `supported-environment` imports only a type of the last, which is erased, so an old Node neither fails to link the
 * bin nor parses the bundle. It then turns on Node's compile cache, so a warm run reuses the compiled bundle and the
 * type-stripped `workspace-checks.config.ts`, and only then loads the command line (`src/app/cli.ts`), dynamically and
 * without a top-level `await`, which would turn off the build's chunk optimizations.
 */
const refusal = unsupportedEnvironment(SUPPORTED_ENVIRONMENT, globalThis.process.platform, globalThis.process.versions.node);

/**
 * Says that the command line could not be loaded, why and the build to run, and ends the process with 2, as every
 * failure that is not Violations does, rather than with Node's 1 for an unhandled rejection, which reads as Violations.
 */
const reportUnloadable = (cause: unknown): void => {
  globalThis.process.stderr.write(`workspace-checks could not load its command line: ${loadFailureText(cause)}\nFix: Run \`npm run build -w @microeinhundert/workspace-checks\` and run the command again.\n`);
  globalThis.process.exitCode = 2;
};

if (refusal === undefined) {
  enableCompileCache(import.meta.url, 'workspace-checks');
  // Not awaited: a chunk that cannot be loaded (a build stopped half-way) is reported by `reportUnloadable`.
  import('#src/app/cli.ts').catch(reportUnloadable);
} else {
  globalThis.process.stderr.write(refusal);
  globalThis.process.exitCode = 2;
}
