import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The guards a team's plugin ships to every repository it is enabled in: pushes stay off shared branches, with the
 * team's own fix and rule page, and a session starts with a note when the plugin is behind its marketplace.
 */
export default defineConfig({
  adapters: {
    forge: {
      options: {},
      use: 'github',
    },
  },
  hookRuntime: '$HOME/.local/share/acme-guardrails/node/bin/node',
  policies: [
    {
      hint: 'Push to your own branch, then open a pull request with gh pr create --fill.',
      id: 'push-target',
      ruleDoc: 'https://wiki.acme.dev/engineering/git',
      use: 'push-target',
    },
    {
      id: 'plugin-freshness',
      options: {
        plugins: ['acme-guardrails'],
      },
      use: 'plugin-freshness',
    },
  ],
});
