#!/usr/bin/env node
import { existsSync } from 'node:fs';

/**
 * The bundled bin, which the package's build writes into `dist/` after `npm ci` has linked the workspace's executables.
 */
const bundle = new URL('../dist/cli.mjs', import.meta.url);

/**
 * Says that the bundle could not be loaded (a build stopped half-way left it cut off), why and the build to run, and
 * ends the process with 1, as every failure of release-kit does, rather than with Node's own 1 and a stack trace for an
 * unhandled rejection.
 *
 * @param {unknown} cause - Why the bundle did not load, as `import()` rejected.
 */
const reportUnloadable = (cause) => {
  globalThis.process.stderr.write(`release-kit could not load its command line: ${globalThis.String(cause)}\nFix: Run \`npm run build -w @microeinhundert/release-kit\` and run the command again.\n`);
  globalThis.process.exitCode = 1;
};

/**
 * The `release-kit` command as the package manager links it. The link needs a file that exists when the package is
 * installed, before `dist/` is built, so this committed file stands in for the bundled bin: it loads `dist/cli.mjs`,
 * which reads the same arguments and sets the exit code, or, where release-kit is not built yet or its bundle cannot
 * be loaded, says how to build it and exits with 1. It imports only a Node builtin, so it runs on whatever Node starts
 * it, and the bundle then checks the platform and Node version itself.
 */
if (existsSync(bundle)) {
  try {
    await import(bundle.href);
  } catch (error) {
    reportUnloadable(error);
  }
} else {
  globalThis.process.stderr.write('release-kit is not built, so it cannot run: build it with `npm run build -w @microeinhundert/release-kit`.\n');
  globalThis.process.exitCode = 1;
}
