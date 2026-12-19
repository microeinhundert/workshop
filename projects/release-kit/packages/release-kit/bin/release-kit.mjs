#!/usr/bin/env node
import { launchKit } from '#bin/kit-launcher.mjs';

/**
 * The `release-kit` command as the package manager links it, before `dist/` is built. The kit launcher beside it, a
 * copy of `@microeinhundert/kit-foundation`'s, runs `dist/cli.mjs`, else the bin's source where the repository holds
 * it, else reports the build to run and exits with 1, as every failure of release-kit does.
 */
await launchKit({
  build: '`npm run build -w @microeinhundert/release-kit`',
  failureExitCode: 1,
  name: 'release-kit',
});
