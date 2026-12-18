import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A repository's configuration that extends the central one: it keeps every rule and Policy of it, adds a protected
 * lockfile, tightens one Policy (a `work-saved` that fails closed), and adds a stop check of its own.
 */
export default defineConfig({
  extend: './central.config.ts',
  permissions: {
    deny: ['Edit(/bun.lock)'],
  },
  policies: [
    {
      failMode: 'closed',
      id: 'work-saved',
      use: 'work-saved',
    },
    {
      id: 'lint',
      options: {
        run: 'npm run lint',
        whenChanged: ['src/**'],
      },
      use: 'stop-command',
    },
  ],
});
