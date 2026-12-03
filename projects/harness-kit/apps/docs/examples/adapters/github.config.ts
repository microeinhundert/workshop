import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * GitHub as the forge and the tracker: pull requests and issues of one repository through the GitHub CLI, with two
 * label-backed statuses an open issue moves through, and the hand-off checks that read them; `status-sync` reads the
 * issue number from a branch such as `feat/12-checkout`.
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
      id: 'forge-guard',
      use: 'forge-guard',
    },
  ],
});
