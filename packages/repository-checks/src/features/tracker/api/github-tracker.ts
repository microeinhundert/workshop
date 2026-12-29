import { BlockerSchema, OpenIssueSchema, PullRequestSchema } from '#src/features/tracker/model/tracker-records.ts';
import { entriesWith, listOf } from '#src/shared/api/github-lists.ts';

/**
 * Reads issues.
 */
const readIssues = listOf(OpenIssueSchema);

/**
 * Reads pull requests.
 */
const readPullRequests = listOf(PullRequestSchema);

/**
 * Reads the issues another one waits for.
 */
const readBlockers = listOf(BlockerSchema);

/**
 * The open issues of a repository (`owner/name`). GitHub lists pull requests among them, which are left out.
 */
export const openIssues = (repository: string) => {
  return readIssues(repository, {
    filter: `${entriesWith('body', 'state_reason')} | select(.pull_request | not) | {
      blockers: {all: .issue_dependencies_summary.total_blocked_by, open: .issue_dependencies_summary.blocked_by},
      body: (.body // ""),
      changedAt: .updated_at,
      isReopened: (.state_reason == "reopened"),
      number,
      title
    }`,
    path: 'issues?state=open&per_page=100',
  });
};

/**
 * The pull requests of a repository that are open or were merged into `main`. A bot's are left out: it quotes the
 * notes of other projects, whose issues have numbers of their own.
 */
export const livePullRequests = (repository: string) => {
  return readPullRequests(repository, {
    filter: `${entriesWith('base', 'body', 'merged_at', 'state', 'user')} | select(.user.type != "Bot") | select(.state == "open" or (.merged_at != null and .base.ref == "main")) | {
      body: (.body // ""),
      mergedAt: .merged_at,
      number
    }`,
    path: 'pulls?state=all&per_page=100',
  });
};

/**
 * The issues that the issue of the number was made to wait for, open and closed.
 */
export const blockersOf = (repository: string, issue: number) => {
  return readBlockers(repository, {
    filter: `${entriesWith('body', 'state', 'state_reason')} | {body: (.body // ""), isDropped: (.state_reason == "not_planned"), isOpen: (.state == "open"), number}`,
    path: `issues/${issue}/dependencies/blocked_by?per_page=100`,
  });
};
