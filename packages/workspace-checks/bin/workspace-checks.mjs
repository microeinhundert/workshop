#!/usr/bin/env node
import { existsSync } from 'node:fs';

/**
 * The bundled bin, which the package's build writes into `dist/` after `npm ci` has linked the workspace's executables.
 */
const bundle = new URL('../dist/cli.mjs', import.meta.url);

/**
 * The `workspace-checks` command as the package manager links it. The link needs a file that exists when the package
 * is installed, before `dist/` is built, so this committed file stands in for the bundled bin: it loads
 * `dist/cli.mjs`, which reads the same arguments and sets the exit code, or, where workspace-checks is not built yet,
 * says how to build it and exits with 2. It imports only a Node builtin, so it runs on whatever Node starts it, and the
 * bundle then checks the platform and Node version itself.
 */
if (existsSync(bundle)) {
  await import(bundle.href);
} else {
  globalThis.process.stderr.write('workspace-checks is not built, so it cannot run: build it with `npm run build -w @microeinhundert/workspace-checks`.\n');
  globalThis.process.exitCode = 2;
}
