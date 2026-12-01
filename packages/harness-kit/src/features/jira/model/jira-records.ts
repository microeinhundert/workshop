import { Schema } from 'effect';

import { AdfNodeSchema } from '#src/features/jira/model/adf-markdown.ts';
import { AccountIdSchema, LinkIdSchema, SprintSchema } from '#src/features/tracker/model/tracker-records.ts';

/**
 * An issue Jira names inside another one (a parent, a linked issue): its key and summary.
 */
const IssueRefSchema = Schema.Struct({
  fields: Schema.optionalKey(
    Schema.Struct({
      summary: Schema.String.pipe(Schema.optionalKey),
    }),
  ),
  key: Schema.String,
});

/**
 * A status of Jira: its name and the key of its category (`new`, `indeterminate` or `done`).
 */
export const JiraStatusSchema = Schema.Struct({
  name: Schema.String,
  statusCategory: Schema.Struct({
    key: Schema.String,
  }),
});

/**
 * A status of Jira.
 */
export type JiraStatus = typeof JiraStatusSchema.Type;

/**
 * A link of a Jira issue as the issue lists it: its id, its type with the type's name, and the issue at its other end,
 * inward (it points at this issue) or outward (this issue points at it).
 */
export const JiraIssueLinkSchema = Schema.Struct({
  id: LinkIdSchema,
  inwardIssue: IssueRefSchema.pipe(Schema.optionalKey),
  outwardIssue: IssueRefSchema.pipe(Schema.optionalKey),
  type: Schema.Struct({
    name: Schema.String,
  }),
});

/**
 * A link of a Jira issue.
 */
export type JiraIssueLink = typeof JiraIssueLinkSchema.Type;

/**
 * The fields of a Jira issue the adapter reads: the summary, status, type, assignee, description (rich text, a string
 * from an older API, or `null`), parent and links. Jira sends more, which decoding ignores.
 */
const JiraIssueFieldsSchema = Schema.Struct({
  assignee: Schema.Struct({
    accountId: AccountIdSchema,
    displayName: Schema.String,
  }).pipe(Schema.NullOr, Schema.optionalKey),
  description: Schema.Union([Schema.String, AdfNodeSchema]).pipe(Schema.NullOr, Schema.optionalKey),
  issuelinks: JiraIssueLinkSchema.pipe(Schema.Array, Schema.optionalKey),
  issuetype: Schema.Struct({
    hierarchyLevel: Schema.Int.pipe(Schema.optionalKey),
    name: Schema.String,
  }).pipe(Schema.NullOr, Schema.optionalKey),
  parent: IssueRefSchema.pipe(Schema.NullOr, Schema.optionalKey),
  status: JiraStatusSchema,
  summary: Schema.String,
});

/**
 * A Jira issue as `GET /rest/api/3/issue/{key}` answers it: the fields the adapter reads, and every other field it was
 * asked for as Jira sends it, by its id.
 */
export const JiraIssueSchema = Schema.Struct({
  fields: Schema.StructWithRest(JiraIssueFieldsSchema, [Schema.Record(Schema.String, Schema.Unknown)]),
  key: Schema.String,
});

/**
 * A Jira issue.
 */
export type JiraIssue = typeof JiraIssueSchema.Type;

/**
 * An issue of a search page: its key and the fields the search asked for, each read where it is needed.
 */
export const JiraFoundIssueSchema = Schema.Struct({
  fields: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  key: Schema.String,
});

/**
 * An issue of a search page.
 */
export type JiraFoundIssue = typeof JiraFoundIssueSchema.Type;

/**
 * One page of `POST /rest/api/3/search/jql`: its issues and, unless it is the last, the token of the next page.
 */
export const JiraSearchPageSchema = Schema.Struct({
  isLast: Schema.Boolean.pipe(Schema.optionalKey),
  issues: Schema.Array(JiraFoundIssueSchema),
  nextPageToken: Schema.String.pipe(Schema.NullOr, Schema.optionalKey),
});

/**
 * One page of a Jira search.
 */
export type JiraSearchPage = typeof JiraSearchPageSchema.Type;

/**
 * A comment on a Jira issue: its author (absent for an anonymous one), its body (rich text, or a string from an older
 * API) and when it was written.
 */
const JiraCommentSchema = Schema.Struct({
  author: Schema.Struct({
    accountId: AccountIdSchema,
    displayName: Schema.String,
  }).pipe(Schema.NullOr, Schema.optionalKey),
  body: Schema.Union([Schema.String, AdfNodeSchema]).pipe(Schema.NullOr, Schema.optionalKey),
  created: Schema.DateTimeUtcFromString,
});

/**
 * A comment on a Jira issue.
 */
export type JiraComment = typeof JiraCommentSchema.Type;

/**
 * One page of `GET /rest/api/3/issue/{key}/comment`: its comments, where it starts and how many the issue has.
 */
export const JiraCommentPageSchema = Schema.Struct({
  comments: Schema.Array(JiraCommentSchema),
  startAt: Schema.Int,
  total: Schema.Int,
});

/**
 * The issues of a search page whose summary the search asked for.
 */
export const SummaryFieldsSchema = Schema.Struct({
  summary: Schema.String,
});

/**
 * The parent a search page's issue names, when the search asked for it.
 */
export const ParentFieldsSchema = Schema.Struct({
  parent: IssueRefSchema.pipe(Schema.NullOr, Schema.optionalKey),
});

/**
 * The value of a sprint field: the sprints an issue is in, any state.
 */
export const SprintFieldSchema = SprintSchema.pipe(Schema.Array, Schema.NullOr);

/**
 * The answer of `POST /rest/api/3/issue`: the new issue's key.
 */
export const JiraCreatedSchema = Schema.Struct({
  key: Schema.String,
});

/**
 * A transition an issue can take now: its id and the status it leads to.
 */
export const JiraTransitionSchema = Schema.Struct({
  id: Schema.String.pipe(Schema.brand('TransitionId')),
  to: JiraStatusSchema,
});

/**
 * A transition an issue can take now.
 */
export type JiraTransition = typeof JiraTransitionSchema.Type;

/**
 * The answer of `GET /rest/api/3/issue/{key}/transitions`.
 */
export const JiraTransitionsSchema = Schema.Struct({
  transitions: Schema.Array(JiraTransitionSchema),
});

/**
 * The account `GET /rest/api/3/myself` names.
 */
export const JiraMyselfSchema = Schema.Struct({
  accountId: AccountIdSchema,
  displayName: Schema.String,
});

/**
 * One issue of a partial rank answer (status 207): its key, its own status and Jira's reasons.
 */
const RankEntrySchema = Schema.Struct({
  errors: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  issueKey: Schema.String,
  status: Schema.Int,
});

/**
 * The answer of `PUT /rest/agile/1.0/issue/rank` that ranked some issues and not others (status 207).
 */
export const JiraRankAnswerSchema = Schema.Struct({
  entries: Schema.Array(RankEntrySchema),
});

/**
 * The body Jira refuses a request with: general messages and messages by field.
 */
export const JiraErrorBodySchema = Schema.Struct({
  errorMessages: Schema.String.pipe(Schema.Array, Schema.optionalKey),
  errors: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
});

/**
 * The body Jira refuses a request with.
 */
export type JiraErrorBody = typeof JiraErrorBodySchema.Type;
