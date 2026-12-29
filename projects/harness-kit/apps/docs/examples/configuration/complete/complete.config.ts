import { defineConfig, GIT_SAFETY, PUBLISHING } from '@microeinhundert/harness-kit';

export default defineConfig({
  permissions: {
    ask: ['Bash(git push origin main*)'],
    deny: [...GIT_SAFETY, ...PUBLISHING, 'Edit(/package-lock.json)', 'Edit(/secrets/**)', 'Read(/secrets/**)'],
  },
  policies: [
    {
      id: 'worktree-health',
      use: 'worktree-health',
    },
    {
      id: 'format',
      options: {
        formatters: [
          {
            preset: 'prettier',
          },
        ],
      },
      use: 'format-on-edit',
    },
    {
      id: 'lint',
      options: {
        linters: [
          {
            preset: 'eslint',
          },
          {
            preset: 'tsc',
          },
        ],
      },
      use: 'lint-on-stop',
    },
    {
      id: 'tests',
      options: {
        run: 'npm test',
        whenChanged: ['src/**', 'tests/**'],
      },
      use: 'stop-command',
    },
    {
      id: 'docs-reminder',
      options: {
        run: 'bin/check-docs {diff_base}',
        whenChanged: ['src/cli/**'],
      },
      use: 'stop-command',
    },
    {
      id: 'work-saved',
      use: 'work-saved',
    },
  ],
  sandbox: {
    enabled: true,
    failIfUnavailable: true,
  },
});
