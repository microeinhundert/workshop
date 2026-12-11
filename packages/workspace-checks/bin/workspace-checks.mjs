#!/usr/bin/env node
import { existsSync } from 'node:fs';

/**
 * The bundled bin, which the package's build writes into `dist/` after `npm ci` has linked the workspace's executables.
 */
const bundle = new URL('../dist/cli.mjs', import.meta.url);

/**
 * Says that the bundle could not be loaded (a build stopped half-way left it cut off), why and the build to run, and
 * ends the process with 2, as every failure that is not Violations does, rather than with Node's 1 for an unhandled
 * rejection, which reads as Violations.
 *
 * @param {unknown} cause - Why the bundle did not load, as `import()` rejected.
 */
const reportUnloadable = (cause) => {
  globalThis.process.stderr.write(`workspace-checks could not load its command line: ${globalThis.String(cause)}\nFix: Run \`npm run build -w @microeinhundert/workspace-checks\` and run the command again.\n`);
  globalThis.process.exitCode = 2;
};

/**
 * The `workspace-checks` command as the package manager links it. The link needs a file that exists when the package
 * is installed, before `dist/` is built, so this committed file stands in for the bundled bin: it loads
 * `dist/cli.mjs`, which reads the same arguments and sets the exit code, or, where workspace-checks is not built yet or
 * its bundle cannot be loaded, says how to build it and exits with 2. It imports only a Node builtin, so it runs on
 * whatever Node starts it, and the bundle then checks the platform and Node version itself.
 */
if (existsSync(bundle)) {
  try {
    await import(bundle.href);
  } catch (error) {
    reportUnloadable(error);
  }
} else {
  globalThis.process.stderr.write('workspace-checks is not built, so it cannot run: build it with `npm run build -w @microeinhundert/workspace-checks`.\n');
  globalThis.process.exitCode = 2;
}
