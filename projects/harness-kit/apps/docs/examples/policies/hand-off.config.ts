import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The hand-off checks on GitHub: every pushed work branch has a pull request, and the final reply links the issues and
 * pull requests it names.
 */
export default defineConfig({
  adapters: {
    forge: {
      options: {
        repository: 'acme/web',
      },
      use: 'github',
    },
    tracker: {
      options: {
        repository: 'acme/web',
      },
      use: 'github',
    },
  },
  policies: [
    {
      id: 'pull-request',
      options: {
        currency: false,
      },
      use: 'pull-request',
    },
    {
      id: 'references',
      use: 'references',
    },
  ],
});
