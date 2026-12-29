import { defineConfig } from '@microeinhundert/harness-kit';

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
        statuses: [
          {
            category: 'in_progress',
            labels: ['in progress'],
            name: 'In Progress',
            state: 'open',
          },
          {
            category: 'in_progress',
            labels: ['in review'],
            name: 'In Review',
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
