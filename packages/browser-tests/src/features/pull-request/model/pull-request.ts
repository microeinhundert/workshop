/**
 * A pull request as the planner reads it: its number, title, body and diff, and the commit at its head.
 */
export interface PullRequest {
  readonly body: string;
  readonly diff: string;
  readonly headCommit: string;
  readonly number: number;
  readonly title: string;
}
