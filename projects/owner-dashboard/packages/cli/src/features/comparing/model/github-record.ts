import { Array, type HashMap, Schema } from 'effect';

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
type IssueRecord = typeof IssueRecordSchema.Type;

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
 * What GitHub knows, by the number it stands under.
 */
export type GithubRecords = HashMap.HashMap<number, GithubRecord>;

/**
 * Whether there is still something to do under a number.
 */
export const isOpen = ({ state }: GithubRecord): boolean => {
  return state === 'OPEN';
};

/**
 * Whether a record is a pull request that has merged.
 */
export const isMergedPullRequest = (record: GithubRecord): record is PullRequestRecord => {
  return GithubRecordSchema.guards.PullRequest(record) && record.state === 'MERGED';
};

/**
 * The label of an issue that a session has taken.
 */
const TAKEN = 'in-progress';

/**
 * Whether a record is an issue that a session has taken.
 */
export const isTaken = (record: GithubRecord): record is IssueRecord => {
  return (
    GithubRecordSchema.guards.Issue(record) &&
    Array.some(record.labels.nodes, ({ name }) => {
      return name === TAKEN;
    })
  );
};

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
  readonly records: GithubRecords;
}
