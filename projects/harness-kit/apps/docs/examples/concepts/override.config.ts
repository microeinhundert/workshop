import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Two ways a person, never the agent, loosens one Policy on purpose: `generated-docs` lets through what it refuses
 * while the session was started with `ALLOW_GENERATED=1`, and `allowed-paths` while the user's own allow file names
 * it.
 */
export default defineConfig({
  policies: [
    {
      id: 'generated-docs',
      options: {
        mirrors: [
          {
            path: 'docs/generated',
          },
        ],
      },
      override: {
        env: 'ALLOW_GENERATED',
      },
      use: 'generated-paths',
    },
    {
      id: 'allowed-paths',
      options: {
        allowOnly: ['src/**', 'tests/**', 'docs/**'],
      },
      override: {
        allowFile: '~/.config/harness-kit/allow.txt',
      },
      use: 'allowed-paths',
    },
  ],
});
