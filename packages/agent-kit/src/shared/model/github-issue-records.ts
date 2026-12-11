import { Array, Schema } from 'effect';

/**
 * An issue (`repos/<owner>/<name>/issues/<n>`, and an item of the issues list), as far as the commands read it: its
 * number, title and state, its labels, assignees and author (`null` where the account is gone), when it was created
 * and, as foreign contracts that state `null` or leave a key out, the GitHub App it was filed through and whether it is
 * a pull request (the issues list holds pull requests too).
 */
export const IssueSchema = Schema.Struct({
  assignees: Schema.Array(
    Schema.Struct({
      login: Schema.String,
    }),
  ),
  created_at: Schema.DateTimeUtcFromString,
  labels: Schema.Array(
    Schema.Struct({
      name: Schema.String,
    }),
  ),
  number: Schema.Int,
  performed_via_github_app: Schema.NullOr(
    Schema.Struct({
      slug: Schema.String,
    }),
  ).pipe(Schema.optionalKey),
  pull_request: Schema.optionalKey(Schema.Json),
  state: Schema.String,
  title: Schema.String,
  user: Schema.NullOr(
    Schema.Struct({
      login: Schema.String,
    }),
  ),
});

/**
 * An issue, decoded.
 */
export type Issue = typeof IssueSchema.Type;

/**
 * A comment of an issue (`repos/<owner>/<name>/issues/<n>/comments`), as far as the commands read it: its id, its text,
 * when it was created and who wrote it (`null` where the account is gone).
 */
export const IssueCommentSchema = Schema.Struct({
  body: Schema.String,
  created_at: Schema.DateTimeUtcFromString,
  id: Schema.Int,
  user: Schema.NullOr(
    Schema.Struct({
      login: Schema.String,
    }),
  ),
});

/**
 * A comment of an issue, decoded.
 */
export type IssueComment = typeof IssueCommentSchema.Type;

/**
 * Whether the issue carries the label.
 */
export const hasLabel = (issue: Issue, label: string) => {
  return Array.some(issue.labels, (present) => {
    return present.name === label;
  });
};

/**
 * Decodes an issue's answer, built once.
 */
export const decodeIssue = Schema.decodeUnknownEffect(IssueSchema);

/**
 * Decodes a comment's answer, built once.
 */
export const decodeIssueComment = Schema.decodeUnknownEffect(IssueCommentSchema);

/**
 * Decodes a page of issues, built once.
 */
export const decodeIssues = Schema.decodeUnknownEffect(Schema.Array(IssueSchema));

/**
 * Decodes a page of comments, built once.
 */
export const decodeIssueComments = Schema.decodeUnknownEffect(Schema.Array(IssueCommentSchema));

/**
 * Decodes whatever a write answers where the command does not read the answer.
 */
export const decodeAnswer = Schema.decodeUnknownEffect(Schema.Json);

/**
 * An issue of a repository by where it is: the repository as `<owner>/<name>` and the issue's number.
 */
export interface IssueRef {
  readonly issue: number;
  readonly repository: string;
}
