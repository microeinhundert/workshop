// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

/**
 * `@microeinhundert/harness-kit/github`: the GitHub adapters, a `Forge` and a GitHub Issues `Tracker`, through GitHub's
 * CLI.
 */
export { gitHubForge } from '#src/features/github/api/github-forge.ts';

export { gitHubIssues } from '#src/features/github/api/github-issues-tracker.ts';

export type { GitHubConnection, GitHubForgeConfig, GitHubIssuesConfig } from '#src/features/github/model/github-config.ts';

export { type GitHubIssueState, GitHubIssueStateSchema, type GitHubIssueStatus } from '#src/features/github/model/github-issue-status.ts';
