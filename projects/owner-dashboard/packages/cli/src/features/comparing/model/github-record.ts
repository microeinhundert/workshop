import { type HashMap, Schema } from 'effect';

/**
 * What GitHub knows of an issue.
 */
const IssueRecordSchema = Schema.Struct({
  __typename: Schema.Literal('Issue'),
  labels: Schema.Struct({
    nodes: Schema.Array(
      Schema.Struct({
        name: Schema.String,
      }),
    ),
  }),
  state: Schema.Literals(['CLOSED', 'OPEN']),
});

/**
 * What GitHub knows of an issue.
 */
export type IssueRecord = typeof IssueRecordSchema.Type;

/**
 * What GitHub knows of a pull request.
 */
const PullRequestRecordSchema = Schema.Struct({
  __typename: Schema.Literal('PullRequest'),
  mergedAt: Schema.OptionFromNullOr(Schema.String),
  state: Schema.Literals(['CLOSED', 'MERGED', 'OPEN']),
});

/**
 * What GitHub knows of a pull request.
 */
export type PullRequestRecord = typeof PullRequestRecordSchema.Type;

/**
 * What GitHub knows under a number: an issue or a pull request.
 */
export const GithubRecordSchema = Schema.Union([IssueRecordSchema, PullRequestRecordSchema]).pipe(Schema.toTaggedUnion('__typename'));

/**
 * What GitHub knows under a number: an issue or a pull request.
 */
export type GithubRecord = typeof GithubRecordSchema.Type;

/**
 * A pull request that waits to go into the main branch.
 */
export const OpenPullRequestSchema = Schema.Struct({
  isDraft: Schema.Boolean,
  number: Schema.Int,
  title: Schema.String,
});

/**
 * What GitHub knew when it was asked.
 */
export interface GithubState {
  /**
   * The open pull requests into the main branch.
   */
  readonly open: readonly (typeof OpenPullRequestSchema.Type)[];
  readonly records: HashMap.HashMap<number, GithubRecord>;
}
