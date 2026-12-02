import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Every branch names its Jira issue (`feat/shop-142-checkout`), nothing is committed on `main`, and each issue's status
 * follows its pull request on GitHub: In Progress while it is a draft, In Review once it is ready, Done once merged.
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
      id: 'branch-name',
      options: {
        taskTypes: ['feat', 'fix', 'chore'],
      },
      use: 'branch-name',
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
