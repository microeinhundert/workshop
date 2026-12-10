// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Function, Option, Schema } from 'effect';

import type { GitHubIssuesConfig } from '#src/features/github/api/github-issue-reads.ts';
import type { GitHubForgeConfig } from '#src/features/github/api/github-pull-requests.ts';
import { GitHubIssueStateSchema } from '#src/features/github/model/github-issue-status.ts';
import { StatusCategorySchema } from '#src/features/tracker/model/tracker-records.ts';

/**
 * How long one `gh` call may take when the configuration gives no `timeoutMillis`.
 */
export const GITHUB_DEFAULT_TIMEOUT = Duration.seconds(10);

/**
 * A repository as `owner/name`.
 */
const RepositorySchema = Schema.String.check(Schema.isPattern(/^[^/\s]+\/[^/\s]+$/u));

/**
 * The host, repository and call timeout every GitHub adapter is configured with: `host`, a GitHub Enterprise Server's
 * host name (`gh`'s default, `github.com`, when absent), `repository` as `owner/name`, and `timeoutMillis`, how long
 * one `gh` call may take (10 seconds when absent).
 */
const CONNECTION_FIELDS = {
  host: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[^/\s]+$/u))),
  repository: RepositorySchema,
  timeoutMillis: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
};

/**
 * The options of the GitHub forge as a configuration writes them (`adapters.forge: { use: 'github', options }`): the
 * repository (the working copy of each call gives it when absent), the call timeout and the marker of the comment that
 * says a pull request is finished.
 */
export const GitHubForgeOptionsSchema = Schema.Struct({
  ...CONNECTION_FIELDS,
  finishMarker: Schema.optionalKey(Schema.NonEmptyString),
  repository: Schema.optionalKey(RepositorySchema),
});

/**
 * A status of the GitHub Issues tracker as a configuration writes it.
 */
const GitHubIssueStatusOptionSchema = Schema.Struct({
  category: StatusCategorySchema,
  labels: Schema.Array(Schema.String),
  name: Schema.NonEmptyString,
  state: GitHubIssueStateSchema,
});

/**
 * The options of the GitHub Issues tracker as a configuration writes them (`adapters.tracker: { use: 'github', options
 * }`): the repository, the call timeout, the statuses told apart by labels, and the MCP tools that write issues.
 */
export const GitHubIssuesOptionsSchema = Schema.Struct({
  ...CONNECTION_FIELDS,
  mcpWriteTools: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  statuses: GitHubIssueStatusOptionSchema.pipe(Schema.Array, Schema.optionalKey),
});

/**
 * The call timeout of written options.
 */
const timeoutOf = (timeoutMillis: number | undefined) => {
  return Option.match(Option.fromUndefinedOr(timeoutMillis), {
    onNone: Function.constant(GITHUB_DEFAULT_TIMEOUT),
    onSome: Duration.millis,
  });
};

/**
 * The GitHub forge's configuration from its decoded options.
 */
export const gitHubForgeConfig = (options: typeof GitHubForgeOptionsSchema.Type): GitHubForgeConfig => {
  return {
    finishMarker: Option.fromUndefinedOr(options.finishMarker),
    host: Option.fromUndefinedOr(options.host),
    repository: Option.fromUndefinedOr(options.repository),
    timeout: timeoutOf(options.timeoutMillis),
  };
};

/**
 * The GitHub Issues tracker's configuration from its decoded options.
 */
export const gitHubIssuesConfig = (options: typeof GitHubIssuesOptionsSchema.Type): GitHubIssuesConfig => {
  return {
    host: Option.fromUndefinedOr(options.host),
    mcpWriteTools: options.mcpWriteTools ?? [],
    repository: options.repository,
    statuses: options.statuses ?? [],
    timeout: timeoutOf(options.timeoutMillis),
  };
};
