import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';
import { defineConfig } from '@microeinhundert/workspace-checks';

/**
 * The configuration `@microeinhundert/workspace-checks` checks this repository by: the packages' scope, and this
 * repository's own Checks of `@microeinhundert/repository-checks`, placed as Checks written in code.
 */
export default defineConfig({
  checks: [...REPOSITORY_CHECKS],
  naming: {
    scope: '@microeinhundert/',
  },
});
