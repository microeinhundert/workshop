#!/usr/bin/env node
import { launchKit } from '#bin/kit-launcher.mjs';

/**
 * The `workspace-checks` command as the package manager links it, before `dist/` is built. The kit launcher beside it,
 * a copy of `@microeinhundert/kit-foundation`'s, runs `dist/cli.mjs`, else the bin's source where the repository holds
 * it, else reports the build to run and exits with 2, as every failure that is not Violations does, rather than with
 * Node's 1 for an unhandled rejection, which reads as Violations.
 */
await launchKit({
  build: '`npm run build -w @microeinhundert/workspace-checks`',
  failureExitCode: 2,
  name: 'workspace-checks',
});
