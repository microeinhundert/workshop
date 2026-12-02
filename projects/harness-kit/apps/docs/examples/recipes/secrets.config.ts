import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The secrets of the repository kept from the agent's writes, by an editing tool or the shell; the harness's own files
 * are protected without an entry, by `self-protection`.
 */
export default defineConfig({
  policies: [
    {
      id: 'secrets',
      options: {
        hint: 'Secrets are rotated by a person: ask for the change instead.',
        paths: ['secrets/**', '**/.env', '**/.env.*'],
      },
      use: 'protected-paths',
    },
  ],
});
