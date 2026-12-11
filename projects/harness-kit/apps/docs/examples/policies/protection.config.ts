import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The Policy every configuration runs, written out to change it: the agent may edit the project's Claude Code settings
 * (a person keeps the hooks in `harness.config.ts` instead). Without this entry it runs with every area protected.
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
  ],
});
