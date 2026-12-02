import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The hand-off checks on GitHub: every pushed work branch has a pull request whose body starts with its issue's URL,
 * the final reply links what it names, and the issue's status follows its pull request.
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
    {
      id: 'status-sync',
      options: {
        roles: [
          {
            role: 'in_flight',
            status: 'In Progress',
          },
          {
            role: 'first_review',
            status: 'In Review',
          },
        ],
      },
      use: 'status-sync',
    },
  ],
});
