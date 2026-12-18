import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The checks a team's plugin ships to every repository it is enabled in: a session starts with a note when the plugin
 * is behind its marketplace, and the stop waits for work that is committed and pushed.
 */
export default defineConfig({
  hookRuntime: '$HOME/.local/share/acme-guardrails/node/bin/node',
  policies: [
    {
      id: 'plugin-freshness',
      options: {
        plugins: ['acme-guardrails'],
      },
      use: 'plugin-freshness',
    },
    {
      id: 'work-saved',
      use: 'work-saved',
    },
  ],
});
