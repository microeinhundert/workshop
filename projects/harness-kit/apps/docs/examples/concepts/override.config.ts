import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Two ways a person, never the agent, loosens one Policy on purpose: `kubectl` lets through what it refuses while the
 * session was started with `ALLOW_KUBECTL=1`, and `lockfiles` while the user's own allow file names it.
 */
export default defineConfig({
  policies: [
    {
      id: 'kubectl',
      options: {
        preset: 'kubectl',
      },
      override: {
        env: 'ALLOW_KUBECTL',
      },
      use: 'command-policy',
    },
    {
      id: 'lockfiles',
      options: {
        paths: ['**/package-lock.json'],
      },
      override: {
        allowFile: '~/.config/harness-kit/allow.txt',
      },
      use: 'protected-paths',
    },
  ],
});
