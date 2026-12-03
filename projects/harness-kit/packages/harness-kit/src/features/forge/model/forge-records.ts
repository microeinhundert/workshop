import { Schema } from 'effect';

/**
 * The state of a pull request: open, closed without merging, or merged.
 */
export const PullRequestStateSchema = Schema.Literals(['closed', 'merged', 'open']).annotate({
  description: 'The state of the pull request: `open`, `closed` without merging, or `merged`.',
});

/**
 * A pull request as `pr_list` lists it: its number, URL, title and state, whether it is a draft, its base and head
 * branches and the commit its head is at (`head_sha`).
 */
export const PullRequestSummarySchema = Schema.Struct({
  base: Schema.String.annotate({
    description: 'The branch the pull request merges into.',
    examples: ['main'],
  }),
  draft: Schema.Boolean.annotate({
    description: 'Whether the pull request is a draft.',
  }),
  head: Schema.String.annotate({
    description: 'The branch the pull request merges from.',
    examples: ['fix-checkout-total'],
  }),
  headSha: Schema.String.annotate({
    description: 'The commit the head branch is at.',
    examples: ['3f2c1a9e5b7d4c6a8e0f1b2c3d4e5f6a7b8c9d0e'],
  }),
  number: Schema.Int.annotate({
    description: 'The number of the pull request.',
  }),
  state: PullRequestStateSchema,
  title: Schema.String.annotate({
    description: 'The title of the pull request.',
    examples: ['Fix the checkout total'],
  }),
  url: Schema.String.annotate({
    description: 'The URL of the pull request on the forge.',
    examples: ['https://github.com/acme/shop/pull/42'],
  }),
}).annotate({
  description: 'A pull request as `pr_list` lists it.',
});

/**
 * A pull request as `pr_list` lists it.
 */
export const PullRequestSummaryCodec = PullRequestSummarySchema.pipe(
  Schema.encodeKeys({
    headSha: 'head_sha',
  }),
  Schema.annotate({
    description: 'A pull request as `pr_list` lists it.',
  }),
);

/**
 * The id the forge gives a review thread, which a reply or a resolution names.
 */
export const ThreadIdSchema = Schema.String.annotate({
  description: 'The id the forge gives the review thread.',
  examples: ['PRRT_kwDOAbc123'],
}).pipe(Schema.brand('ThreadId'));

/**
 * The id the forge gives a comment.
 */
export const CommentIdSchema = Schema.String.annotate({
  description: 'The id the forge gives the comment.',
  examples: ['IC_kwDOAbc456'],
}).pipe(Schema.brand('CommentId'));

/**
 * A comment on a pull request or in one of its review threads: its author's login, its text, its URL and when it was
 * written (`created_at`, ISO 8601).
 */
export const ForgeCommentSchema = Schema.Struct({
  author: Schema.String.annotate({
    description: "The login of the comment's author.",
    examples: ['ada'],
  }),
  body: Schema.String.annotate({
    description: 'The text of the comment.',
    examples: ['Should this round to cents?'],
  }),
  createdAt: Schema.String.annotate({
    description: 'When the comment was written, as an ISO 8601 time.',
    examples: ['2026-11-30T14:05:00Z'],
  }),
  id: CommentIdSchema,
  url: Schema.String.annotate({
    description: 'The URL of the comment on the forge.',
    examples: ['https://github.com/acme/shop/pull/42#discussion_r1001'],
  }),
}).pipe(
  Schema.encodeKeys({
    createdAt: 'created_at',
  }),
  Schema.annotate({
    description: 'A comment on a pull request or in one of its review threads.',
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
  comments: Schema.Array(ForgeCommentSchema).annotate({
    description: 'The comments of the thread, oldest first.',
  }),
  id: ThreadIdSchema,
  line: Schema.OptionFromNullOr(Schema.Int).pipe(
    Schema.annotateEncoded({
      description: 'The line the thread is on; `null` for a thread on a whole file.',
    }),
  ),
  outdated: Schema.Boolean.annotate({
    description: 'Whether the code the thread is on has changed since it was written.',
  }),
  path: Schema.String.annotate({
    description: 'The file the thread is on.',
    examples: ['src/cart/total.ts'],
  }),
  resolved: Schema.Boolean.annotate({
    description: 'Whether the thread is resolved.',
  }),
}).annotate({
  description: 'A review thread of a pull request.',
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
  author: Schema.String.annotate({
    description: "The login of the pull request's author.",
    examples: ['ada'],
  }),
  body: Schema.String.annotate({
    description: 'The description of the pull request.',
    examples: ['Rounds the total to cents before tax.'],
  }),
  createdAt: Schema.String.annotate({
    description: 'When the pull request was opened, as an ISO 8601 time.',
    examples: ['2026-11-30T14:05:00Z'],
  }),
  editedAt: Schema.OptionFromNullOr(
    Schema.String.annotate({
      examples: ['2026-11-30T16:20:00Z'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'When the pull request was last edited, as an ISO 8601 time; `null` when it never was.',
    }),
  ),
  finish: Schema.OptionFromNullOr(ForgeCommentSchema).pipe(
    Schema.annotateEncoded({
      description: 'The newest comment that carries the configured finish marker; `null` when there is none or no marker is configured.',
    }),
  ),
  fork: Schema.Boolean.annotate({
    description: 'Whether the head branch is in another repository.',
  }),
  headCommittedAt: Schema.OptionFromNullOr(
    Schema.String.annotate({
      examples: ['2026-11-30T14:00:00Z'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'When the head commit was made, as an ISO 8601 time.',
    }),
  ),
  threads: Schema.Array(ReviewThreadSchema).annotate({
    description: 'The review threads of the pull request.',
  }),
}).pipe(
  Schema.encodeKeys({
    createdAt: 'created_at',
    editedAt: 'edited_at',
    headCommittedAt: 'head_committed_at',
    headSha: 'head_sha',
  }),
  Schema.annotate({
    description: 'A pull request as `pr_get` reads it: what `pr_list` lists, with its body, author, review threads and finish comment.',
  }),
);

/**
 * A pull request as `pr_get` reads it.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * What a command line does to the forge, as `classify_command` reads it: only reads it (`read`), writes to it
 * (`write`), merges a pull request (`merge`) or approves one (`approve`); `none` when it does not run the forge's CLI
 * at all, and `unreadable` when what it sends comes from a file, the input or a shell expansion, so it may do any of
 * them. Anything else the adapter cannot read for sure counts as a `write`.
 */
export const CommandKindSchema = Schema.Literals(['approve', 'merge', 'none', 'read', 'unreadable', 'write']).annotate({
  description: "What the command line does to the forge: `read`, `write`, `merge`, `approve`, `none` when it does not run the forge's CLI, or `unreadable` when what it sends comes from a file, the input or a shell expansion.",
});

/**
 * What a command line does to the forge.
 */
export type CommandKind = typeof CommandKindSchema.Type;
