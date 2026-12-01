import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The two Policies every configuration runs, written out to change them: the agent may edit the project's Claude Code
 * settings (a person keeps the hooks in `harness.config.ts` instead), and the hook bypass also refuses `SKIP_HOOKS=1`.
 * Without these entries both run with every area protected.
 */
export default defineConfig({
  policies: [
    {
      id: 'self-protection',
      options: {
        settings: false,
      },
      use: 'self-protection',
    },
    {
      id: 'hook-bypass',
      options: {
        disableEnvs: [
          {
            name: 'HUSKY',
            onlyIfExists: '.husky',
            value: '0',
          },
          {
            name: 'SKIP_HOOKS',
            value: '1',
          },
        ],
      },
      use: 'hook-bypass',
    },
  ],
});
