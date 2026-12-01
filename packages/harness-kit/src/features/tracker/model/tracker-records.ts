import { Schema } from 'effect';

import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * Where a status stands in a tracker's workflow, whatever the tracker calls it: not started, in progress or done.
 */
export const StatusCategorySchema = Schema.Literals(['done', 'in_progress', 'to_do']);

/**
 * Where a status stands in a tracker's workflow.
 */
export type StatusCategory = typeof StatusCategorySchema.Type;

/**
 * The status of an issue: the tracker's own name for it, such as `In Review`, and its category.
 */
export const IssueStatusSchema = Schema.Struct({
  category: StatusCategorySchema,
  name: Schema.String,
}).annotate({
  identifier: 'IssueStatus',
});

/**
 * The status of an issue.
 */
export type IssueStatus = typeof IssueStatusSchema.Type;

/**
 * The type of an issue: its name, such as `Bug`, and its level in the tracker's hierarchy (0 for a plain issue, higher
 * for a parent such as an epic, lower for a sub-task).
 */
export const IssueTypeSchema = Schema.Struct({
  level: Schema.Int,
  name: Schema.String,
}).annotate({
  identifier: 'IssueType',
});

/**
 * The id of an account on a tracker or a forge, such as a Jira account id or a GitHub login.
 */
export const AccountIdSchema = Schema.String.pipe(Schema.brand('AccountId'));

/**
 * The id of an account on a tracker or a forge.
 */
export type AccountId = typeof AccountIdSchema.Type;

/**
 * A person of a tracker or a forge: the account's id there (`account_id`) and the name it shows.
 */
export const PersonSchema = Schema.Struct({
  accountId: AccountIdSchema,
  name: Schema.String,
}).pipe(
  Schema.encodeKeys({
    accountId: 'account_id',
  }),
  Schema.annotate({
    identifier: 'Person',
  }),
);

/**
 * A person of a tracker or a forge.
 */
export type Person = typeof PersonSchema.Type;

/**
 * The id a tracker gives a link between two issues, which `link {remove: id}` takes.
 */
export const LinkIdSchema = Schema.String.pipe(Schema.brand('LinkId'));

/**
 * The id of a link between two issues.
 */
export type LinkId = typeof LinkIdSchema.Type;

/**
 * A link between two issues: the issue `from` stands in the relation `type` to the issue `to`, such as `#12` `parent`
 * `#10` (#12 is a sub-issue of #10) or `T-2` `blocks` `T-3`.
 */
export const IssueLinkSchema = Schema.Struct({
  from: Schema.String,
  id: LinkIdSchema,
  to: Schema.String,
  type: Schema.String,
}).annotate({
  identifier: 'IssueLink',
});

/**
 * A link between two issues.
 */
export type IssueLink = typeof IssueLinkSchema.Type;

/**
 * The fields of an issue by their tracker-specific names, such as `labels` or a custom field's id, with JSON values.
 */
export const IssueFieldsSchema = Schema.Record(Schema.String, Schema.Json);

/**
 * The fields of an issue by their tracker-specific names.
 */
export type IssueFields = typeof IssueFieldsSchema.Type;

/**
 * An issue as `get_issue` reads it: its key and title, status, type and assignee (`null` when it has none), its
 * description as Markdown (`description_md`; the adapter converts a tracker's rich text, so the core never sees it), the
 * key of its parent (`null` when it has none), its links, and the values of the fields the caller named (`fields`, by the
 * names it used; an adapter may leave it out when the caller named none). The kit's own names have values of the kit's shapes: `estimate` a number or
 * `null`, `sprint` the sprints the issue is in (`[{id, name, state}]`), `subtasks` the keys of its sub-tasks; any other
 * name holds the tracker's own JSON value, `null` when the issue has none.
 */
export const IssueDetailsSchema = Schema.Struct({
  assignee: Schema.OptionFromNullOr(PersonSchema),
  descriptionMd: Schema.String,
  fields: Schema.optionalKey(IssueFieldsSchema),
  key: Schema.String,
  links: Schema.Array(IssueLinkSchema),
  parent: Schema.OptionFromNullOr(Schema.String),
  status: IssueStatusSchema,
  title: Schema.String,
  type: Schema.OptionFromNullOr(IssueTypeSchema),
}).pipe(
  Schema.encodeKeys({
    descriptionMd: 'description_md',
  }),
  Schema.annotate({
    identifier: 'IssueDetails',
  }),
);

/**
 * An issue as `get_issue` reads it.
 */
export type IssueDetails = typeof IssueDetailsSchema.Type;

/**
 * A comment on an issue as `get_comments` reads it: its author (`null` when the tracker names none, such as a deleted
 * account), when it was written (`created_at`, an ISO 8601 date-time, read as UTC) and its text as Markdown (`body_md`; the adapter converts a
 * tracker's rich text, so the core never sees it).
 */
export const IssueCommentSchema = Schema.Struct({
  author: Schema.OptionFromNullOr(PersonSchema),
  bodyMd: Schema.String,
  createdAt: Schema.DateTimeUtcFromString,
}).pipe(
  Schema.encodeKeys({
    bodyMd: 'body_md',
    createdAt: 'created_at',
  }),
  Schema.annotate({
    identifier: 'IssueComment',
  }),
);

/**
 * A comment on an issue.
 */
export type IssueComment = typeof IssueCommentSchema.Type;

/**
 * What a tracker says of itself in `capabilities`, beside the operations it supports: the pattern of its issue keys
 * (`key_pattern`, a regular expression without anchors), the URL of an issue with `{key}` in place of its key
 * (`issue_url_template`), and what counts as a write to it: the names of MCP tools (`mcp_write_tools`), and patterns of
 * command lines that write (`cli_write_patterns`) or create an issue (`create_patterns`).
 */
export const TrackerCapabilitiesSchema = Schema.Struct({
  cliWritePatterns: Schema.Array(RegExpTextSchema),
  createPatterns: Schema.Array(RegExpTextSchema),
  issueUrlTemplate: Schema.String,
  keyPattern: RegExpTextSchema,
  mcpWriteTools: Schema.Array(Schema.String),
  operations: Schema.Array(OperationNameSchema),
}).pipe(
  Schema.encodeKeys({
    cliWritePatterns: 'cli_write_patterns',
    createPatterns: 'create_patterns',
    issueUrlTemplate: 'issue_url_template',
    keyPattern: 'key_pattern',
    mcpWriteTools: 'mcp_write_tools',
  }),
  Schema.annotate({
    identifier: 'TrackerCapabilities',
  }),
);

/**
 * What a tracker says of itself in `capabilities`.
 */
export type TrackerCapabilities = typeof TrackerCapabilitiesSchema.Type;

/**
 * An issue `find_recent` found: its key, its title and its URL.
 */
export const FoundIssueSchema = Schema.Struct({
  key: Schema.String,
  title: Schema.String,
  url: Schema.String,
}).annotate({
  identifier: 'FoundIssue',
});

/**
 * An issue `find_recent` found.
 */
export type FoundIssue = typeof FoundIssueSchema.Type;

/**
 * The id a tracker gives a sprint.
 */
export const SprintIdSchema = Schema.Int.pipe(Schema.brand('SprintId'));

/**
 * A sprint of a board: its id, its name and its state, such as `active`.
 */
export const SprintSchema = Schema.Struct({
  id: SprintIdSchema,
  name: Schema.String,
  state: Schema.String,
}).annotate({
  identifier: 'Sprint',
});

/**
 * A sprint of a board.
 */
export type Sprint = typeof SprintSchema.Type;
