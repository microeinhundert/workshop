import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The session-start checks of a monorepo: the CodeGraph index synced, the workspace's `@acme/` packages loaded from
 * this checkout, and a worktree warned when its base is stale or the disk runs low.
 */
export default defineConfig({
  policies: [
    {
      id: 'codegraph',
      use: 'codegraph',
    },
    {
      id: 'workspace-links',
      options: {
        scope: '@acme/',
      },
      use: 'workspace-links',
    },
    {
      id: 'worktree-health',
      options: {
        lowDisk: '20 GiB',
      },
      use: 'worktree-health',
    },
  ],
});
