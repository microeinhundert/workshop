import { defineConfig } from '@microeinhundert/harness-kit';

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
