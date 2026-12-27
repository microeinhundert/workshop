import { Array, Effect, Function, Option, Schema } from 'effect';

import type { ChangedFile, ForgeCommit } from '#src/features/forge/model/forge-change-records.ts';
import { ghApi, type GhEndpoint, ghReader } from '#src/features/github/api/gh-run.ts';
import type { GitHubConnection } from '#src/features/github/model/github-config.ts';
import { AccountIdSchema } from '#src/features/tracker/model/tracker-records.ts';

/**
 * A changed file as GitHub's REST API lists it.
 */
const RestFileSchema = Schema.Struct({
  additions: Schema.Int,
  deletions: Schema.Int,
  filename: Schema.String,
  previous_filename: Schema.optionalKey(Schema.String),
  status: Schema.String,
});

/**
 * A commit as GitHub's REST API lists it.
 */
const RestCommitSchema = Schema.Struct({
  commit: Schema.Struct({
    author: Schema.NullOr(
      Schema.Struct({
        date: Schema.String,
        name: Schema.String,
      }),
    ),
    message: Schema.String,
  }),
  sha: Schema.String,
});

/**
 * Reads every page of a list `gh api --paginate --slurp` printed.
 */
const pagesOf = <Item extends Schema.Top>(item: Item) => {
  return item.pipe(Schema.Array, Schema.Array);
};

/**
 * Reads the files of a pull request.
 */
const readFiles = ghReader(pagesOf(RestFileSchema));

/**
 * Reads the commits of a pull request.
 */
const readCommits = ghReader(pagesOf(RestCommitSchema));

/**
 * Reads a comparison of two refs.
 */
const readComparison = ghReader(
  Schema.Struct({
    ahead_by: Schema.Int,
    behind_by: Schema.Int,
    commits: Schema.Array(RestCommitSchema),
    files: RestFileSchema.pipe(Schema.Array, Schema.optionalKey),
    status: Schema.String,
  }),
);

/**
 * Reads a repository.
 */
const readRepository = ghReader(
  Schema.Struct({
    archived: Schema.Boolean,
    default_branch: Schema.String,
    full_name: Schema.String,
    html_url: Schema.String,
    private: Schema.Boolean,
  }),
);

/**
 * Reads the signed-in account.
 */
const readUser = ghReader(
  Schema.Struct({
    login: Schema.String,
    name: Schema.NullOr(Schema.String),
  }),
);

/**
 * A changed file as the forge's records read it.
 */
const toFile = (file: typeof RestFileSchema.Type): ChangedFile => {
  return {
    additions: file.additions,
    deletions: file.deletions,
    path: file.filename,
    previousPath: Option.fromUndefinedOr(file.previous_filename),
    status: file.status,
  };
};

/**
 * A commit as the forge's records read it; a commit without author data has an empty author and date.
 */
const toCommit = (commit: typeof RestCommitSchema.Type): ForgeCommit => {
  const author = Option.fromNullOr(commit.commit.author);

  return {
    author: Option.match(author, {
      onNone: Function.constant(''),
      onSome: (known) => {
        return known.name;
      },
    }),
    committedAt: Option.match(author, {
      onNone: Function.constant(''),
      onSome: (known) => {
        return known.date;
      },
    }),
    message: commit.commit.message,
    sha: commit.sha,
  };
};

/**
 * The REST path of a pull request of the connection's repository, with the given suffix.
 */
const pullPath = (connection: GitHubConnection, number: number, suffix: string) => {
  return `repos/${connection.repository}/pulls/${number}/${suffix}`;
};

/**
 * `pr_files`: the files a pull request changes, every page of them.
 */
export const pullRequestFiles = Effect.fn('pullRequestFiles')(function* (connection: GitHubConnection, number: number) {
  const pages = yield* readFiles(connection, 'pr_files', ghApi(pullPath(connection, number, 'files'), '--paginate', '--slurp'));

  return {
    files: Array.map(Array.flatten(pages), toFile),
  };
});

/**
 * `pr_commits`: the commits of a pull request, oldest first, every page of them.
 */
export const pullRequestCommits = Effect.fn('pullRequestCommits')(function* (connection: GitHubConnection, number: number) {
  const pages = yield* readCommits(connection, 'pr_commits', ghApi(pullPath(connection, number, 'commits'), '--paginate', '--slurp'));

  return {
    commits: Array.map(Array.flatten(pages), toCommit),
  };
});

/**
 * `compare`: how a head compares with a base.
 */
export const compareRefs = Effect.fn('compareRefs')(function* (connection: GitHubConnection, refs: { readonly base: string; readonly head: string }) {
  const comparison = yield* readComparison(connection, 'compare', ghApi(`repos/${connection.repository}/compare/${refs.base}...${refs.head}`));

  return {
    aheadBy: comparison.ahead_by,
    behindBy: comparison.behind_by,
    commits: Array.map(comparison.commits, toCommit),
    files: Array.map(comparison.files ?? [], toFile),
    status: comparison.status,
  };
});

/**
 * `repo_get`: the connection's repository.
 */
export const getRepository = Effect.fn('getRepository')(function* (connection: GitHubConnection) {
  const repository = yield* readRepository(connection, 'repo_get', ghApi(`repos/${connection.repository}`));

  return {
    archived: repository.archived,
    defaultBranch: repository.default_branch,
    nameWithOwner: repository.full_name,
    private: repository.private,
    url: repository.html_url,
  };
});

/**
 * `whoami`: the account `gh` is signed in as, named by its login when it has no name.
 */
export const signedInAccount = Effect.fn('signedInAccount')(function* (connection: GhEndpoint, operation: string) {
  const user = yield* readUser(connection, operation, ghApi('user'));

  return {
    accountId: AccountIdSchema.make(user.login),
    name: user.name ?? user.login,
  };
});
