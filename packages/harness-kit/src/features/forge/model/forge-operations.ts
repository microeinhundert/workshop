import { Schema } from 'effect';

import { ChangedFileSchema, CommandKindSchema, ComparisonSchema, ForgeCommitSchema, ForgeRepositorySchema, PullRequestSchema, PullRequestSummaryCodec, ReviewThreadSchema } from '#src/features/forge/model/forge-records.ts';
import { PersonSchema } from '#src/features/tracker/model/tracker-records.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * An empty object, the input of an operation that needs none; a record of no values, since the JSON Schema of an empty
 * struct reads "anything but null".
 */
const NothingSchema = Schema.Record(Schema.String, Schema.Never);

/**
 * The number of a pull request.
 */
const PullRequestNumberSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1));

/**
 * The input of an operation on one pull request: its number.
 */
const PullRequestInputSchema = Schema.Struct({
  number: PullRequestNumberSchema,
});

/**
 * The pull request `pr_get` reads, by its number.
 */
export const PullRequestByNumberSchema = PullRequestInputSchema;

/**
 * The pull request `pr_get` reads, by its head branch: the newest one of that head, in any state.
 */
export const PullRequestByBranchSchema = Schema.Struct({
  branch: Schema.String,
});

/**
 * `pr_get`: one pull request, `{number}` or `{branch}` → `{number, url, title, state, draft, base, head, head_sha,
 * body, author, fork, created_at, edited_at, head_committed_at, threads[], finish}`; none is refused as `not_found`.
 */
export const PR_GET_OPERATION = defineOperation('pr_get', Schema.Union([PullRequestByNumberSchema, PullRequestByBranchSchema]), PullRequestSchema);

/**
 * `pr_list`: the newest pull requests in a state, of a head branch if one is given, `{state, head?, limit}` →
 * `{pull_requests[]}`.
 */
export const PR_LIST_OPERATION = defineOperation(
  'pr_list',
  Schema.Struct({
    head: Schema.OptionFromOptionalNullOr(Schema.String),
    limit: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    state: Schema.Literals(['all', 'closed', 'merged', 'open']),
  }),
  Schema.Struct({
    pullRequests: Schema.Array(PullRequestSummaryCodec),
  }).pipe(
    Schema.encodeKeys({
      pullRequests: 'pull_requests',
    }),
  ),
);

/**
 * `pr_threads`: the review threads of a pull request, `{number}` → `{threads[]}`.
 */
export const PR_THREADS_OPERATION = defineOperation(
  'pr_threads',
  PullRequestInputSchema,
  Schema.Struct({
    threads: Schema.Array(ReviewThreadSchema),
  }),
);

/**
 * `pr_files`: the files a pull request changes, `{number}` → `{files[]}`.
 */
export const PR_FILES_OPERATION = defineOperation(
  'pr_files',
  PullRequestInputSchema,
  Schema.Struct({
    files: Schema.Array(ChangedFileSchema),
  }),
);

/**
 * `compare`: how a head compares with a base, `{base, head}` → `{status, ahead_by, behind_by, commits[], files[]}`.
 */
export const COMPARE_OPERATION = defineOperation(
  'compare',
  Schema.Struct({
    base: Schema.String,
    head: Schema.String,
  }),
  ComparisonSchema,
);

/**
 * `pr_commits`: the commits of a pull request, oldest first, `{number}` → `{commits[]}`.
 */
export const PR_COMMITS_OPERATION = defineOperation(
  'pr_commits',
  PullRequestInputSchema,
  Schema.Struct({
    commits: Schema.Array(ForgeCommitSchema),
  }),
);

/**
 * `repo_get`: the repository the forge adapter works on, `{}` → `{name_with_owner, default_branch, url, private,
 * archived}`.
 */
export const REPO_GET_OPERATION = defineOperation('repo_get', NothingSchema, ForgeRepositorySchema);

/**
 * `whoami`: the account the adapter acts as, `{}` → `{account_id, name}`.
 */
export const WHOAMI_OPERATION = defineOperation('whoami', NothingSchema, PersonSchema);

/**
 * `classify_command`: what a command line, as its words, does to the forge, `{argv}` → `{kind}`: `read`, `write`,
 * `merge`, `approve`, or `none` when it does not run the forge's CLI.
 */
export const CLASSIFY_COMMAND_OPERATION = defineOperation(
  'classify_command',
  Schema.Struct({
    argv: Schema.Array(Schema.String),
  }),
  Schema.Struct({
    kind: CommandKindSchema,
  }),
);
