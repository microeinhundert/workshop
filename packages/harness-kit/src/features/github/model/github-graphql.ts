import { Array, Function, Option, pipe, Schema, String } from 'effect';

import { CommentIdSchema, type ForgeComment, type PullRequest, type PullRequestSummarySchema, type ReviewThread, ThreadIdSchema } from '#src/features/forge/model/forge-records.ts';

/**
 * The author GitHub names for a deleted account.
 */
const GHOST = 'ghost';

/**
 * An account as GitHub's GraphQL API names it: its login, or `null` for a deleted one.
 */
const GqlActorSchema = Schema.NullOr(
  Schema.Struct({
    login: Schema.String,
  }),
);

/**
 * A comment as GitHub's GraphQL API reads it.
 */
const GqlCommentSchema = Schema.Struct({
  author: GqlActorSchema,
  body: Schema.String,
  createdAt: Schema.String,
  id: CommentIdSchema,
  url: Schema.String,
});

/**
 * A list of nodes of GitHub's GraphQL API.
 */
const nodesOf = <Node extends Schema.Top>(node: Node) => {
  return Schema.Struct({
    nodes: Schema.Array(node),
  });
};

/**
 * Where a page of a list read forward ends: whether a page follows, and the cursor to ask for it with.
 */
const ForwardPageSchema = Schema.Struct({
  endCursor: Schema.NullOr(Schema.String),
  hasNextPage: Schema.Boolean,
});

/**
 * A page of a list of GitHub's GraphQL API read forward (`first`, `after`): its nodes and where it ends.
 */
const forwardPageOf = <Node extends Schema.Top>(node: Node) => {
  return Schema.Struct({
    nodes: Schema.Array(node),
    pageInfo: ForwardPageSchema,
  });
};

/**
 * The cursor of the page after a page read forward; none on the last page.
 */
export const nextCursor = (page: typeof ForwardPageSchema.Type) => {
  return Option.filter(Option.fromNullOr(page.endCursor), () => {
    return page.hasNextPage;
  });
};

/**
 * A page of the comments of a review thread, read forward.
 */
export const GqlThreadCommentsSchema = forwardPageOf(GqlCommentSchema);

/**
 * A review thread as GitHub's GraphQL API reads it, with the first page of its comments.
 */
const GqlThreadSchema = Schema.Struct({
  comments: GqlThreadCommentsSchema,
  id: ThreadIdSchema,
  isOutdated: Schema.Boolean,
  isResolved: Schema.Boolean,
  line: Schema.NullOr(Schema.Int),
  path: Schema.String,
});

/**
 * A review thread as GitHub's GraphQL API reads it.
 */
export type GqlThread = typeof GqlThreadSchema.Type;

/**
 * A page of the review threads of a pull request as GitHub's GraphQL API reads them, read forward.
 */
export const GqlThreadsSchema = forwardPageOf(GqlThreadSchema);

/**
 * A page of the comments of a pull request, read backward from the newest (`last`, `before`): its nodes, oldest first,
 * whether an older page precedes it and the cursor to ask for that with.
 */
export const GqlPullRequestCommentsSchema = Schema.Struct({
  nodes: Schema.Array(GqlCommentSchema),
  pageInfo: Schema.Struct({
    hasPreviousPage: Schema.Boolean,
    startCursor: Schema.NullOr(Schema.String),
  }),
});

/**
 * The cursor of the page before a page of comments read backward; none on the oldest page.
 */
export const previousCursor = (page: typeof GqlPullRequestCommentsSchema.Type) => {
  return Option.filter(Option.fromNullOr(page.pageInfo.startCursor), () => {
    return page.pageInfo.hasPreviousPage;
  });
};

/**
 * A pull request as GitHub's GraphQL API lists it.
 */
export const GqlSummarySchema = Schema.Struct({
  baseRefName: Schema.String,
  headRefName: Schema.String,
  headRefOid: Schema.String,
  isDraft: Schema.Boolean,
  number: Schema.Int,
  state: Schema.Literals(['CLOSED', 'MERGED', 'OPEN']),
  title: Schema.String,
  url: Schema.String,
});

/**
 * A pull request as GitHub's GraphQL API reads it for `pr_get`.
 */
export const GqlPullRequestSchema = Schema.Struct({
  ...GqlSummarySchema.fields,
  author: GqlActorSchema,
  body: Schema.String,
  comments: GqlPullRequestCommentsSchema,
  commits: nodesOf(
    Schema.Struct({
      commit: Schema.Struct({
        committedDate: Schema.String,
      }),
    }),
  ),
  createdAt: Schema.String,
  isCrossRepository: Schema.Boolean,
  lastEditedAt: Schema.NullOr(Schema.String),
  reviewThreads: GqlThreadsSchema,
});

/**
 * A pull request as GitHub's GraphQL API lists it.
 */
type GqlSummary = typeof GqlSummarySchema.Type;

/**
 * A comment as GitHub's GraphQL API reads it.
 */
export type GqlComment = typeof GqlCommentSchema.Type;

/**
 * The login of an account, or `ghost` for a deleted one.
 */
const loginOf = (actor: typeof GqlActorSchema.Type) => {
  return Option.fromNullishOr(actor).pipe(
    Option.map((account) => {
      return account.login;
    }),
    Option.getOrElse(Function.constant(GHOST)),
  );
};

/**
 * A comment as the forge's records read it.
 */
const toComment = (comment: GqlComment): ForgeComment => {
  return {
    author: loginOf(comment.author),
    body: comment.body,
    createdAt: comment.createdAt,
    id: comment.id,
    url: comment.url,
  };
};

/**
 * A review thread as the forge's records read it, with every one of its comments.
 */
export const toReviewThread = (thread: GqlThread, comments: readonly GqlComment[]): ReviewThread => {
  return {
    comments: Array.map(comments, toComment),
    id: thread.id,
    line: Option.fromNullOr(thread.line),
    outdated: thread.isOutdated,
    path: thread.path,
    resolved: thread.isResolved,
  };
};

/**
 * A pull request as `pr_list` lists it.
 */
export const toSummary = (pullRequest: GqlSummary): typeof PullRequestSummarySchema.Type => {
  return {
    base: pullRequest.baseRefName,
    draft: pullRequest.isDraft,
    head: pullRequest.headRefName,
    headSha: pullRequest.headRefOid,
    number: pullRequest.number,
    state: String.toLowerCase(pullRequest.state),
    title: pullRequest.title,
    url: pullRequest.url,
  };
};

/**
 * The newest of the comments that carries the given finish marker, if a marker is configured.
 */
export const finishOf = (comments: readonly GqlComment[], finishMarker: Option.Option<string>) => {
  return Option.flatMap(finishMarker, (marker) => {
    return Array.findLast(comments, (comment) => {
      return pipe(comment.body, String.includes(marker));
    });
  }).pipe(Option.map(toComment));
};

/**
 * What `pr_get` reads of a pull request beyond its first answer: every review thread with every comment, and the
 * newest comment that carries the finish marker, however old.
 */
export interface PullRequestPages {
  readonly finish: Option.Option<ForgeComment>;
  readonly threads: readonly ReviewThread[];
}

/**
 * A pull request as `pr_get` reads it, with every review thread and its finish comment.
 */
export const toPullRequest = (pullRequest: typeof GqlPullRequestSchema.Type, pages: PullRequestPages): PullRequest => {
  return {
    ...toSummary(pullRequest),
    author: loginOf(pullRequest.author),
    body: pullRequest.body,
    createdAt: pullRequest.createdAt,
    editedAt: Option.fromNullOr(pullRequest.lastEditedAt),
    finish: pages.finish,
    fork: pullRequest.isCrossRepository,
    headCommittedAt: Array.last(pullRequest.commits.nodes).pipe(
      Option.map((node) => {
        return node.commit.committedDate;
      }),
    ),
    threads: pages.threads,
  };
};
