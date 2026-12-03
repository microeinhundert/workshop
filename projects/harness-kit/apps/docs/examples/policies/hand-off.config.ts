import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * The hand-off checks on GitHub: every pushed work branch has a pull request whose body starts with its issue's URL,
 * the final reply links what it names, the issue's status follows its pull request (a branch `feat/12-docs` names
 * issue 12), and an issue in progress has an owner and a description once a command wrote to it.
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
        statuses: [
          {
            category: 'in_progress',
            labels: ['in progress'],
            name: 'In Progress',
            state: 'open',
          },
        ],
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
        branchKey: '^[^/]+/([0-9]+)',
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
    {
      id: 'tracker-fields',
      options: {
        defaults: {
          estimate: false,
          sprint: false,
        },
      },
      use: 'tracker-fields',
    },
  ],
});
