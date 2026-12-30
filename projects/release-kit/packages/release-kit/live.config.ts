import { suitesApart } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * The configuration of `npm run test:live`: the contracts against the live services alone, their reads and never a
 * write. GitHub reads `GITHUB_REPOSITORY`, with `GITHUB_TOKEN` where it is private, and npm the public registry.
 */
export default defineConfig({
  test: suitesApart('live', {
    // Room for a read that is retried: one try alone may wait 30 s (`REQUEST_TIMEOUT` in `transient-retry.ts`).
    testTimeout: 120_000,
  }),
});
