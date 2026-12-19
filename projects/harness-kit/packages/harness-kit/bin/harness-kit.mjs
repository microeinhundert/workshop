#!/usr/bin/env node
import { launchKit } from '#bin/kit-launcher.mjs';

/**
 * The `harness-kit` command as the package manager links it, before `dist/` is built (`npm ci` builds it in its
 * `prepare` script). The kit launcher beside it, a copy of `@microeinhundert/kit-foundation`'s, runs `dist/cli.mjs`,
 * else the bin's source where the repository holds it, else reports the build to run and exits with 2.
 */
await launchKit({
  build: '`npm ci` or `npm run build -w @microeinhundert/harness-kit`',
  failureExitCode: 2,
  name: 'harness-kit',
});
