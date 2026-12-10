// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { ChangedFileSchema, ComparisonSchema, ForgeCommitSchema, ForgeRepositorySchema } from '#src/features/forge/model/forge-comparison-records.ts';
import { CommandKindSchema, PullRequestSchema, PullRequestSummaryCodec, ReviewThreadSchema } from '#src/features/forge/model/forge-records.ts';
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
const PullRequestNumberSchema = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
  description: 'The number of the pull request.',
  examples: [42],
});

/**
 * The input of an operation on one pull request: its number, by which `pr_get` also reads a pull request.
 */
export const PullRequestByNumberSchema = Schema.Struct({
  number: PullRequestNumberSchema,
});

/**
 * The pull request `pr_get` reads, by its head branch: the newest one of that head, in any state.
 */
export const PullRequestByBranchSchema = Schema.Struct({
  branch: Schema.String.annotate({
    description: 'The head branch of the pull request; the newest pull request of that head is read, in any state.',
    examples: ['fix-checkout-total'],
  }),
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
    head: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['fix-checkout-total'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: 'The head branch to list the pull requests of; every head when absent.',
      }),
    ),
    limit: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: 'The most pull requests to list, newest first.',
      examples: [20],
    }),
    state: Schema.Literals(['all', 'closed', 'merged', 'open']).annotate({
      description: 'The state of the pull requests to list; `all` lists every state.',
    }),
  }),
  Schema.Struct({
    pullRequests: Schema.Array(PullRequestSummaryCodec).annotate({
      description: 'The pull requests, newest first.',
    }),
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
  PullRequestByNumberSchema,
  Schema.Struct({
    threads: Schema.Array(ReviewThreadSchema).annotate({
      description: 'The review threads of the pull request.',
    }),
  }),
);

/**
 * `pr_files`: the files a pull request changes, `{number}` → `{files[]}`.
 */
export const PR_FILES_OPERATION = defineOperation(
  'pr_files',
  PullRequestByNumberSchema,
  Schema.Struct({
    files: Schema.Array(ChangedFileSchema).annotate({
      description: 'The files the pull request changes.',
    }),
  }),
);

/**
 * `compare`: how a head compares with a base, `{base, head}` → `{status, ahead_by, behind_by, commits[], files[]}`.
 */
export const COMPARE_OPERATION = defineOperation(
  'compare',
  Schema.Struct({
    base: Schema.String.annotate({
      description: 'The branch, tag or commit to compare against.',
      examples: ['main'],
    }),
    head: Schema.String.annotate({
      description: 'The branch, tag or commit to compare.',
      examples: ['fix-checkout-total'],
    }),
  }),
  ComparisonSchema,
);

/**
 * `pr_commits`: the commits of a pull request, oldest first, `{number}` → `{commits[]}`.
 */
export const PR_COMMITS_OPERATION = defineOperation(
  'pr_commits',
  PullRequestByNumberSchema,
  Schema.Struct({
    commits: Schema.Array(ForgeCommitSchema).annotate({
      description: 'The commits of the pull request, oldest first.',
    }),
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
    argv: Schema.Array(
      Schema.String.annotate({
        examples: ['gh'],
      }),
    ).annotate({
      description: 'The words of the command line, program first.',
    }),
  }),
  Schema.Struct({
    kind: CommandKindSchema,
  }),
);
