import { Schema } from 'effect';

/**
 * A file of a pull request (`repos/<owner>/<name>/pulls/<n>/files`), as far as the commands read it: its path and, for
 * a renamed file, the path it had.
 */
export const ChangedFileSchema = Schema.Struct({
  filename: Schema.String,
  previous_filename: Schema.optionalKey(Schema.String),
});

/**
 * A changed file of a pull request, decoded.
 */
export type ChangedFile = typeof ChangedFileSchema.Type;

/**
 * A pull request (`repos/<owner>/<name>/pulls/<n>`), as far as the commands read it: how many files it changes, whether
 * it is open or a draft, the commit its branch ends in and its labels.
 */
export const PullRequestSchema = Schema.Struct({
  changed_files: Schema.Int,
  draft: Schema.Boolean,
  head: Schema.Struct({
    sha: Schema.String,
  }),
  labels: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  state: Schema.String,
});

/**
 * A pull request, decoded.
 */
export type PullRequest = typeof PullRequestSchema.Type;

/**
 * An event of an issue or pull request (`repos/<owner>/<name>/issues/<n>/events`), as far as the commands read it: its
 * kind, the label it names, who caused it and, as a foreign contract that states `null`, the GitHub App it went
 * through.
 */
export const IssueEventSchema = Schema.Struct({
  actor: Schema.NullOr(
    Schema.Struct({
      login: Schema.String,
    }),
  ).pipe(Schema.optionalKey),
  created_at: Schema.DateTimeUtcFromString,
  event: Schema.String,
  label: Schema.optionalKey(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  performed_via_github_app: Schema.NullOr(
    Schema.Struct({
      slug: Schema.String,
    }),
  ).pipe(Schema.optionalKey),
});

/**
 * An event of a pull request, decoded.
 */
export type IssueEvent = typeof IssueEventSchema.Type;

/**
 * A check run of a commit (`repos/<owner>/<name>/commits/<sha>/check-runs`), as far as the commands read it: its name,
 * how far it is, how it ended and when it started, where GitHub states `null` for a run that has not.
 */
export const CheckRunSchema = Schema.Struct({
  conclusion: Schema.NullOr(Schema.String),
  name: Schema.String,
  started_at: Schema.NullOr(Schema.DateTimeUtcFromString),
  status: Schema.String,
});

/**
 * A check run, decoded.
 */
export type CheckRun = typeof CheckRunSchema.Type;

/**
 * A repository (`repos/<owner>/<name>`), as far as the commands read it: the login of its owner.
 */
export const RepositorySchema = Schema.Struct({
  owner: Schema.Struct({
    login: Schema.String,
  }),
});

/**
 * Decodes a pull request's answer, built once.
 */
export const decodePullRequest = Schema.decodeUnknownEffect(PullRequestSchema);

/**
 * Decodes a repository's answer, built once.
 */
export const decodeRepository = Schema.decodeUnknownEffect(RepositorySchema);
