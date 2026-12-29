// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import type { Duration, Option } from 'effect';

import type { GitHubIssueStatus } from '#src/features/github/model/github-issue-status.ts';

/**
 * Where a GitHub adapter works: the host (a GitHub Enterprise Server's, or none for `gh`'s default, `github.com` unless
 * `GH_HOST` says otherwise), the repository (`owner/name`) and how long one `gh` call may take before it is stopped.
 */
export interface GitHubConnection {
  readonly host: Option.Option<string>;
  readonly repository: string;
  readonly timeout: Duration.Duration;
}

/**
 * Where a GitHub forge works, with the marker of the comment that says a pull request is finished, if one is used.
 */
export interface GitHubForgeConfig {
  readonly finishMarker: Option.Option<string>;
  readonly host: Option.Option<string>;
  readonly repository: Option.Option<string>;
  readonly timeout: Duration.Duration;
}

/**
 * Where a GitHub Issues tracker works, with the statuses it reads from
 * issue states and labels and the MCP tools that count as writes to it.
 */
export interface GitHubIssuesConfig extends GitHubConnection {
  readonly mcpWriteTools: readonly string[];
  readonly statuses: readonly GitHubIssueStatus[];
}
