import { defineConfig, GIT_SAFETY, KUBECTL_READ_ONLY } from '@microeinhundert/harness-kit';

/**
 * A team's first configuration: git commands that lose work and every `kubectl` verb that changes a cluster denied by
 * Claude Code's own permission rules, every edited TypeScript file formatted with Prettier, and the timestamp of a new
 * Rails migration checked.
 */
export default defineConfig({
  permissions: {
    deny: [...GIT_SAFETY, ...KUBECTL_READ_ONLY],
  },
  policies: [
    {
      id: 'format',
      options: {
        formatters: [
          {
            glob: '**/*.ts',
            preset: 'prettier',
          },
        ],
      },
      use: 'format-on-edit',
    },
    {
      id: 'migrations',
      options: {
        glob: 'db/migrate/*.rb',
        hint: 'Generate it with bin/rails generate migration <name>.',
        nameRegex: '^(\\d{14})_',
      },
      use: 'new-file',
    },
  ],
});
