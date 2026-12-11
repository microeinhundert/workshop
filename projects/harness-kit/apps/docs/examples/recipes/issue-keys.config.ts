import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Every pushed work branch has a pull request on GitHub, and the final reply links every issue (`#32`) and pull
 * request (`PR 12`) it names. GitHub Issues is the tracker; a Jira site takes its place with the `jira` adapter.
 */
export default defineConfig({
  adapters: {
    forge: {
      options: {
        repository: 'acme/shop',
      },
      use: 'github',
    },
    tracker: {
      options: {
        repository: 'acme/shop',
      },
      use: 'github',
    },
  },
  policies: [
    {
      id: 'pull-request',
      use: 'pull-request',
    },
    {
      id: 'references',
      use: 'references',
    },
  ],
});
