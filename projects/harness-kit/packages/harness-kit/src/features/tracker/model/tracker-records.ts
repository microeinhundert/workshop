import { Schema } from 'effect';

import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * Where a status stands in a tracker's workflow, whatever the tracker calls it: not started, in progress or done.
 */
export const StatusCategorySchema = Schema.Literals(['done', 'in_progress', 'to_do']).annotate({
  description: "Where the status stands in the tracker's workflow, whatever the tracker calls it: `to_do` (not started), `in_progress` or `done`.",
});

/**
 * Where a status stands in a tracker's workflow.
 */
export type StatusCategory = typeof StatusCategorySchema.Type;

/**
 * The status of an issue: the tracker's own name for it, such as `In Review`, and its category.
 */
export const IssueStatusSchema = Schema.Struct({
  category: StatusCategorySchema,
  name: Schema.String.annotate({
    description: "The tracker's own name for the status, such as `In Review`.",
    examples: ['In Review'],
  }),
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
  level: Schema.Int.annotate({
    description: "The type's level in the tracker's hierarchy: 0 for a plain issue, higher for a parent such as an epic, lower for a sub-task.",
    examples: [0],
  }),
  name: Schema.String.annotate({
    description: "The tracker's name for the type, such as `Bug`.",
    examples: ['Bug'],
  }),
}).annotate({
  identifier: 'IssueType',
});

/**
 * The id of an account on a tracker or a forge, such as a Jira account id or a GitHub login.
 */
export const AccountIdSchema = Schema.String.pipe(
  Schema.annotate({
    description: 'The id of the account on the tracker or forge, such as a Jira account id or a GitHub login.',
    examples: ['5b10ac8d82e05b22cc7d4ef5'],
  }),
  Schema.brand('AccountId'),
);

/**
 * The id of an account on a tracker or a forge.
 */
export type AccountId = typeof AccountIdSchema.Type;

/**
 * A person of a tracker or a forge: the account's id there (`account_id`) and the name it shows.
 */
export const PersonSchema = Schema.Struct({
  accountId: AccountIdSchema,
  name: Schema.String.annotate({
    description: 'The name the account shows on the tracker or forge.',
    examples: ['Ada Lovelace'],
  }),
}).pipe(
  Schema.encodeKeys({
    accountId: 'account_id',
  }),
  Schema.annotate({
    description: "A person of a tracker or a forge: the account's id there and the name it shows.",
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
export const LinkIdSchema = Schema.String.pipe(
  Schema.annotate({
    description: 'The id the tracker gives a link between two issues, which `link {remove: id}` takes.',
    examples: ['10042'],
  }),
  Schema.brand('LinkId'),
);

/**
 * The id of a link between two issues.
 */
export type LinkId = typeof LinkIdSchema.Type;

/**
 * A link between two issues: the issue `from` stands in the relation `type` to the issue `to`, such as `#12` `parent`
 * `#10` (#12 is a sub-issue of #10) or `T-2` `blocks` `T-3`.
 */
export const IssueLinkSchema = Schema.Struct({
  from: Schema.String.annotate({
    description: 'The key of the issue the link starts at.',
    examples: ['SHOP-123'],
  }),
  id: LinkIdSchema,
  to: Schema.String.annotate({
    description: 'The key of the issue the link points to.',
    examples: ['SHOP-120'],
  }),
  type: Schema.String.annotate({
    description: 'The relation the issue `from` stands in to the issue `to`, such as `blocks` or `parent`.',
    examples: ['blocks'],
  }),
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
  assignee: Schema.OptionFromNullOr(PersonSchema).pipe(
    Schema.annotateEncoded({
      description: 'The person the issue is assigned to, `null` when it has none.',
    }),
  ),
  descriptionMd: Schema.String.annotate({
    description: "The description of the issue as Markdown; the adapter converts the tracker's rich text, so the kit never sees it.",
    examples: ['The cart total ignores the discount code.'],
  }),
  fields: Schema.optionalKey(
    IssueFieldsSchema.annotate({
      description:
        "The values of the fields the caller named, by the names it used; an adapter may leave it out when the caller named none. `estimate` is a number or `null`, `sprint` the sprints the issue is in (`[{id, name, state}]`), `subtasks` the keys of its sub-tasks; any other name holds the tracker's own JSON value, `null` when the issue has none.",
      examples: [
        {
          estimate: 3,
          labels: ['checkout'],
        },
      ],
    }),
  ),
  key: Schema.String.annotate({
    description: 'The key of the issue, such as `SHOP-123`.',
    examples: ['SHOP-123'],
  }),
  links: Schema.Array(IssueLinkSchema).annotate({
    description: 'The links between the issue and other issues.',
  }),
  parent: Schema.OptionFromNullOr(
    Schema.String.annotate({
      examples: ['SHOP-100'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'The key of the parent of the issue, `null` when it has none.',
    }),
  ),
  status: IssueStatusSchema.annotate({
    description: 'The status the issue is in.',
  }),
  title: Schema.String.annotate({
    description: 'The title of the issue.',
    examples: ['Fix the checkout total'],
  }),
  type: Schema.OptionFromNullOr(IssueTypeSchema).pipe(
    Schema.annotateEncoded({
      description: 'The type of the issue, `null` when the tracker names none.',
    }),
  ),
}).pipe(
  Schema.encodeKeys({
    descriptionMd: 'description_md',
  }),
  Schema.annotate({
    description: 'An issue as `get_issue` reads it: its key and title, status, type, assignee, description, parent, links and the fields the caller named.',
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
  author: Schema.OptionFromNullOr(PersonSchema).pipe(
    Schema.annotateEncoded({
      description: 'The person who wrote the comment, `null` when the tracker names none, such as for a deleted account.',
    }),
  ),
  bodyMd: Schema.String.annotate({
    description: "The text of the comment as Markdown; the adapter converts the tracker's rich text, so the kit never sees it.",
    examples: ['Reproduced on `fix-checkout-total`.'],
  }),
  createdAt: Schema.DateTimeUtcFromString.pipe(
    Schema.annotateEncoded({
      description: 'When the comment was written, an ISO 8601 date-time read as UTC.',
      examples: ['2026-11-30T14:05:00Z'],
    }),
  ),
}).pipe(
  Schema.encodeKeys({
    bodyMd: 'body_md',
    createdAt: 'created_at',
  }),
  Schema.annotate({
    description: 'A comment on an issue: its author, when it was written and its text.',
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
  cliWritePatterns: Schema.Array(
    RegExpTextSchema.annotate({
      examples: [RegExpTextSchema.make('^jira issue (create|edit)\\b')],
    }),
  ).annotate({
    description: 'Patterns of command lines that write to the tracker.',
  }),
  createPatterns: Schema.Array(
    RegExpTextSchema.annotate({
      examples: [RegExpTextSchema.make('^jira issue create\\b')],
    }),
  ).annotate({
    description: 'Patterns of command lines that create an issue.',
  }),
  issueUrlTemplate: Schema.String.annotate({
    description: 'The URL of an issue with `{key}` in place of its key.',
    examples: ['https://acme.atlassian.net/browse/{key}'],
  }),
  keyPattern: RegExpTextSchema.annotate({
    description: "The pattern of the tracker's issue keys, a regular expression without anchors.",
    examples: [RegExpTextSchema.make('[A-Z][A-Z0-9]*-\\d+')],
  }),
  mcpWriteTools: Schema.Array(
    Schema.String.annotate({
      examples: ['mcp__atlassian__createJiraIssue'],
    }),
  ).annotate({
    description: 'The names of the MCP tools that write to the tracker.',
  }),
  operations: Schema.Array(OperationNameSchema).annotate({
    description: 'The names of the operations the tracker supports.',
  }),
}).pipe(
  Schema.encodeKeys({
    cliWritePatterns: 'cli_write_patterns',
    createPatterns: 'create_patterns',
    issueUrlTemplate: 'issue_url_template',
    keyPattern: 'key_pattern',
    mcpWriteTools: 'mcp_write_tools',
  }),
  Schema.annotate({
    description: 'What a tracker says of itself in `capabilities`, beside the operations it supports: its issue key pattern, issue URL template and what counts as a write to it.',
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
  key: Schema.String.annotate({
    description: 'The key of the issue found, such as `SHOP-123`.',
    examples: ['SHOP-123'],
  }),
  title: Schema.String.annotate({
    description: 'The title of the issue found.',
    examples: ['Fix the checkout total'],
  }),
  url: Schema.String.annotate({
    description: 'The URL of the issue found.',
    examples: ['https://acme.atlassian.net/browse/SHOP-123'],
  }),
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
export const SprintIdSchema = Schema.Int.pipe(Schema.brand('SprintId')).annotate({
  description: 'The id the tracker gives the sprint.',
});

/**
 * A sprint of a board: its id, its name and its state, such as `active`.
 */
export const SprintSchema = Schema.Struct({
  id: SprintIdSchema,
  name: Schema.String.annotate({
    description: 'The name of the sprint.',
    examples: ['Sprint 24'],
  }),
  state: Schema.String.annotate({
    description: 'The state of the sprint, such as `active`.',
    examples: ['active'],
  }),
}).annotate({
  identifier: 'Sprint',
});

/**
 * A sprint of a board.
 */
export type Sprint = typeof SprintSchema.Type;
