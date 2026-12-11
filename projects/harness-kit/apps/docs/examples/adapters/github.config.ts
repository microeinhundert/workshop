import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * GitHub as the forge and the tracker: pull requests and issues of one repository through the GitHub CLI, with two
 * label-backed statuses an open issue moves through (for `harness-kit tracker transition`), and the `pull-request`
 * hand-off check that reads the forge.
 */
export default defineConfig({
  adapters: {
    forge: {
      options: {
        repository: 'acme/storefront',
      },
      use: 'github',
    },
    tracker: {
      options: {
        repository: 'acme/storefront',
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
  ],
});
