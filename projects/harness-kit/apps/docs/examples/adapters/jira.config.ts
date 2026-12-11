import { defineConfig } from '@microeinhundert/harness-kit';

/**
 * Jira Cloud as the tracker, signed in with an API token from the environment, and the check that reads it: issue keys
 * of the `SHOP` project linked in the final reply.
 */
export default defineConfig({
  adapters: {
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
        statuses: {
          review: ['In Review', 'Code Review'],
        },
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
  ],
  tracker: {
    dedupeWindowMinutes: 60,
    titleRule: {
      emojiPrefixMaxWords: 6,
    },
  },
});
