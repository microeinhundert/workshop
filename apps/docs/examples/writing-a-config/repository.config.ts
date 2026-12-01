import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * A repository's configuration that extends the central one: it keeps every Policy of it, tightens two of them (one
 * more protected lockfile, and a `work-saved` that fails closed), and adds a stop check of its own.
 */
export default defineConfig({
  extend: './central.config.ts',
  policies: [
    {
      id: 'lockfiles',
      options: {
        paths: ['**/package-lock.json', '**/pnpm-lock.yaml', '**/bun.lock'],
      },
      use: 'protected-paths',
    },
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
