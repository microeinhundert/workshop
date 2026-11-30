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
 * The review threads of a pull request as GitHub's GraphQL API reads them.
 */
export const GqlThreadsSchema = nodesOf(
  Schema.Struct({
    comments: nodesOf(GqlCommentSchema),
    id: ThreadIdSchema,
    isOutdated: Schema.Boolean,
    isResolved: Schema.Boolean,
    line: Schema.NullOr(Schema.Int),
    path: Schema.String,
  }),
);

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
  comments: nodesOf(GqlCommentSchema),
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
type GqlComment = typeof GqlCommentSchema.Type;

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
 * The review threads of a pull request as the forge's records read them.
 */
export const toThreads = (threads: typeof GqlThreadsSchema.Type): readonly ReviewThread[] => {
  return Array.map(threads.nodes, (thread) => {
    return {
      comments: Array.map(thread.comments.nodes, toComment),
      id: thread.id,
      line: Option.fromNullOr(thread.line),
      outdated: thread.isOutdated,
      path: thread.path,
      resolved: thread.isResolved,
    };
  });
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
 * The newest comment that carries the given finish marker, if a marker is configured.
 */
const finishOf = (comments: readonly GqlComment[], finishMarker: Option.Option<string>) => {
  return Option.flatMap(finishMarker, (marker) => {
    return Array.findLast(comments, (comment) => {
      return pipe(comment.body, String.includes(marker));
    });
  }).pipe(Option.map(toComment));
};

/**
 * A pull request as `pr_get` reads it, its finish comment found by the given marker.
 */
export const toPullRequest = (pullRequest: typeof GqlPullRequestSchema.Type, finishMarker: Option.Option<string>): PullRequest => {
  return {
    ...toSummary(pullRequest),
    author: loginOf(pullRequest.author),
    body: pullRequest.body,
    createdAt: pullRequest.createdAt,
    editedAt: Option.fromNullOr(pullRequest.lastEditedAt),
    finish: finishOf(pullRequest.comments.nodes, finishMarker),
    fork: pullRequest.isCrossRepository,
    headCommittedAt: Array.last(pullRequest.commits.nodes).pipe(
      Option.map((node) => {
        return node.commit.committedDate;
      }),
    ),
    threads: toThreads(pullRequest.reviewThreads),
  };
};
