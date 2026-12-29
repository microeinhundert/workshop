import { defineConfig } from '@microeinhundert/harness-kit';

export default defineConfig({
  policies: [
    {
      id: 'workspace-links',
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
