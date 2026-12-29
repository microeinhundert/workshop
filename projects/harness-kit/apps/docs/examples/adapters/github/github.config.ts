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
  policies: [],
});
