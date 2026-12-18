import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Each Jira issue's status follows its pull request on GitHub: In Progress while it is a draft, In Review once it is
 * ready, Done once merged. The issue key comes from the branch (`feat/shop-142-checkout`).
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
        credentials: {
          emailVariable: 'JIRA_EMAIL',
          tokenVariable: 'JIRA_API_TOKEN',
        },
        site: 'https://acme.atlassian.net',
        writes: {
          cliPatterns: ['^jira issue (edit|move|assign)'],
          createPatterns: ['^jira issue create'],
          mcpTools: [],
        },
      },
      use: 'jira',
    },
  },
  policies: [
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
          {
            role: 'deploy_queue',
            status: 'Done',
          },
        ],
      },
      use: 'status-sync',
    },
  ],
});
