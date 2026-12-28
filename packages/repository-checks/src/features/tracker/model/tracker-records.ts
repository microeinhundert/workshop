import { Schema } from 'effect';

/**
 * An open issue as far as its state is judged by it: its text, when it last changed, whether it was closed before and
 * opened again, and how many issues it was made to wait for, and how many of them are open.
 */
export const OpenIssueSchema = Schema.Struct({
  blockers: Schema.Struct({
    all: Schema.Int,
    open: Schema.Int,
  }),
  body: Schema.String,
  changedAt: Schema.DateTimeUtcFromString,
  isReopened: Schema.Boolean,
  number: Schema.Int,
  title: Schema.String,
});

/**
 * An open issue.
 */
export type OpenIssue = typeof OpenIssueSchema.Type;

/**
 * A pull request that is open or was merged into `main`: its text, and when it was merged, `null` for an open one.
 */
export const PullRequestSchema = Schema.Struct({
  body: Schema.String,
  mergedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  number: Schema.Int,
});

/**
 * A pull request that is open or was merged into `main`.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * An issue another one waits for: its text, whether it is still open, and whether it was closed as not planned.
 */
export const BlockerSchema = Schema.Struct({
  body: Schema.String,
  isDropped: Schema.Boolean,
  isOpen: Schema.Boolean,
  number: Schema.Int,
});

/**
 * An issue another one waits for.
 */
export type Blocker = typeof BlockerSchema.Type;
