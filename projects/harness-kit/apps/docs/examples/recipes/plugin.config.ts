import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The guards a team's plugin ships to every repository it is enabled in: generated docs stay off the agent's edits,
 * with the team's own fix and rule page, every pushed branch needs a pull request, and a session starts with a note
 * when the plugin is behind its marketplace.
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
      hint: 'Change the source of the generated file, then regenerate it with npm run docs:sync.',
      id: 'generated-docs',
      options: {
        mirrors: [
          {
            path: 'docs/generated',
          },
        ],
      },
      ruleDoc: 'https://wiki.acme.dev/engineering/generated-files',
      use: 'generated-paths',
    },
    {
      id: 'pull-request',
      use: 'pull-request',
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
