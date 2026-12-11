import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';
import { defineConfig } from '@microeinhundert/workspace-checks';

/**
 * The repository's workspace-checks configuration: the Checks the root runs over the whole repository, the built-in
 * ones by their entries and this repository's own Checks of `@microeinhundert/repository-checks`, placed as Checks
 * written in code.
 */
export default defineConfig({
  checks: [
    {
      id: 'mcp-parity',
      use: 'mcp-parity',
    },
    {
      id: 'vite-plus-pins',
      use: 'vite-plus-pins',
    },
    ...REPOSITORY_CHECKS,
  ],
});
