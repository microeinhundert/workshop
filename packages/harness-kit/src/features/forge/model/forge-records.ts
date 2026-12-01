import { Schema } from 'effect';

/**
 * The state of a pull request: open, closed without merging, or merged.
 */
export const PullRequestStateSchema = Schema.Literals(['closed', 'merged', 'open']);

/**
 * A pull request as `pr_list` lists it: its number, URL, title and state, whether it is a draft, its base and head
 * branches and the commit its head is at (`head_sha`).
 */
export const PullRequestSummarySchema = Schema.Struct({
  base: Schema.String,
  draft: Schema.Boolean,
  head: Schema.String,
  headSha: Schema.String,
  number: Schema.Int,
  state: PullRequestStateSchema,
  title: Schema.String,
  url: Schema.String,
});

/**
 * A pull request as `pr_list` lists it.
 */
export const PullRequestSummaryCodec = PullRequestSummarySchema.pipe(
  Schema.encodeKeys({
    headSha: 'head_sha',
  }),
);

/**
 * The id the forge gives a review thread, which a reply or a resolution names.
 */
export const ThreadIdSchema = Schema.String.pipe(Schema.brand('ThreadId'));

/**
 * The id the forge gives a comment.
 */
export const CommentIdSchema = Schema.String.pipe(Schema.brand('CommentId'));

/**
 * A comment on a pull request or in one of its review threads: its author's login, its text, its URL and when it was
 * written (`created_at`, ISO 8601).
 */
export const ForgeCommentSchema = Schema.Struct({
  author: Schema.String,
  body: Schema.String,
  createdAt: Schema.String,
  id: CommentIdSchema,
  url: Schema.String,
}).pipe(
  Schema.encodeKeys({
    createdAt: 'created_at',
  }),
  Schema.annotate({
    identifier: 'ForgeComment',
  }),
);

/**
 * A comment on a pull request or in one of its review threads.
 */
export type ForgeComment = typeof ForgeCommentSchema.Type;

/**
 * A review thread of a pull request: the file and line it is on (`null` for a thread on a whole file), whether it is
 * resolved and whether the code it is on has changed since (`outdated`), and its comments, oldest first.
 */
export const ReviewThreadSchema = Schema.Struct({
  comments: Schema.Array(ForgeCommentSchema),
  id: ThreadIdSchema,
  line: Schema.OptionFromNullOr(Schema.Int),
  outdated: Schema.Boolean,
  path: Schema.String,
  resolved: Schema.Boolean,
}).annotate({
  identifier: 'ReviewThread',
});

/**
 * A review thread of a pull request.
 */
export type ReviewThread = typeof ReviewThreadSchema.Type;

/**
 * A pull request as `pr_get` reads it: what `pr_list` lists, with its body and author, whether its head is in another
 * repository (`fork`), when it was opened and last edited (`edited_at`, `null` when never), when its head commit was
 * made (`head_committed_at`), its review threads, and the newest comment that carries the configured finish marker
 * (`finish`, `null` when there is none or no marker is configured).
 */
export const PullRequestSchema = Schema.Struct({
  ...PullRequestSummarySchema.fields,
  author: Schema.String,
  body: Schema.String,
  createdAt: Schema.String,
  editedAt: Schema.OptionFromNullOr(Schema.String),
  finish: Schema.OptionFromNullOr(ForgeCommentSchema),
  fork: Schema.Boolean,
  headCommittedAt: Schema.OptionFromNullOr(Schema.String),
  threads: Schema.Array(ReviewThreadSchema),
}).pipe(
  Schema.encodeKeys({
    createdAt: 'created_at',
    editedAt: 'edited_at',
    headCommittedAt: 'head_committed_at',
    headSha: 'head_sha',
  }),
);

/**
 * A pull request as `pr_get` reads it.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * A file a pull request or a comparison changes: its path, how it changed (`added`, `modified`, `removed`, `renamed`
 * …), the lines it adds and removes, and the path it had before a rename (`previous_path`, `null` otherwise).
 */
export const ChangedFileSchema = Schema.Struct({
  additions: Schema.Int,
  deletions: Schema.Int,
  path: Schema.String,
  previousPath: Schema.OptionFromNullOr(Schema.String),
  status: Schema.String,
}).pipe(
  Schema.encodeKeys({
    previousPath: 'previous_path',
  }),
  Schema.annotate({
    identifier: 'ChangedFile',
  }),
);

/**
 * A file a pull request or a comparison changes.
 */
export type ChangedFile = typeof ChangedFileSchema.Type;

/**
 * A commit: its hash, its message, its author's name and when it was made (`committed_at`).
 */
export const ForgeCommitSchema = Schema.Struct({
  author: Schema.String,
  committedAt: Schema.String,
  message: Schema.String,
  sha: Schema.String,
}).pipe(
  Schema.encodeKeys({
    committedAt: 'committed_at',
  }),
  Schema.annotate({
    identifier: 'ForgeCommit',
  }),
);

/**
 * A commit.
 */
export type ForgeCommit = typeof ForgeCommitSchema.Type;

/**
 * How a head compares with a base: `ahead`, `behind`, `diverged` or `identical`, by how many commits each way, with the
 * commits the head adds and the files it changes.
 */
export const ComparisonSchema = Schema.Struct({
  aheadBy: Schema.Int,
  behindBy: Schema.Int,
  commits: Schema.Array(ForgeCommitSchema),
  files: Schema.Array(ChangedFileSchema),
  status: Schema.String,
}).pipe(
  Schema.encodeKeys({
    aheadBy: 'ahead_by',
    behindBy: 'behind_by',
  }),
);

/**
 * A repository of the forge: its `owner/name`, default branch and URL, and whether it is private or archived.
 */
export const ForgeRepositorySchema = Schema.Struct({
  archived: Schema.Boolean,
  defaultBranch: Schema.String,
  nameWithOwner: Schema.String,
  private: Schema.Boolean,
  url: Schema.String,
}).pipe(
  Schema.encodeKeys({
    defaultBranch: 'default_branch',
    nameWithOwner: 'name_with_owner',
  }),
);

/**
 * What a command line does to the forge, as `classify_command` reads it: only reads it (`read`), writes to it
 * (`write`), merges a pull request (`merge`) or approves one (`approve`); `none` when it does not run the forge's CLI
 * at all, and `unreadable` when what it sends comes from a file, the input or a shell expansion, so it may do any of
 * them. Anything else the adapter cannot read for sure counts as a `write`.
 */
export const CommandKindSchema = Schema.Literals(['approve', 'merge', 'none', 'read', 'unreadable', 'write']);

/**
 * What a command line does to the forge.
 */
export type CommandKind = typeof CommandKindSchema.Type;
