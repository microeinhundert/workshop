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
        credentials: {
          emailVariable: 'JIRA_EMAIL',
          tokenVariable: 'JIRA_API_TOKEN',
        },
        fields: {
          estimate: 'customfield_10016',
          sprint: 'customfield_10020',
        },
        site: 'https://acme.atlassian.net',
        writes: {
          cliPatterns: ['^jira issue (edit|move|assign)'],
          createPatterns: ['^jira issue create'],
          mcpTools: ['mcp__atlassian__editJiraIssue', 'mcp__atlassian__createJiraIssue'],
        },
      },
      use: 'jira',
    },
  },
  policies: [
    {
      id: 'references',
      options: {
        keyPrefixes: ['SHOP'],
      },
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
          {
            role: 'deploy_queue',
            status: 'Done',
          },
        ],
      },
      use: 'status-sync',
    },
    {
      id: 'tracker-fields',
      use: 'tracker-fields',
    },
  ],
});
