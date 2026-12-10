// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { IssueFieldsSchema } from '#src/features/tracker/model/issue-field-values.ts';
import { IssueCommentSchema, IssueDetailsSchema, IssueStatusSchema, TrackerCapabilitiesSchema } from '#src/features/tracker/model/tracker-records.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * An issue of a tracker as the kit reads it so far: its key, such as `T-1`. An operation that needs more fields adds
 * them here; decoding ignores the fields it does not name.
 */
export const TrackerIssueSchema = Schema.Struct({
  key: Schema.String.annotate({
    description: 'The key of the issue, such as `T-1`.',
    examples: ['SHOP-123'],
  }),
});

/**
 * `count` (optional): how many issues match a query, `{query}` → `{count}`. Without it the kit pages through `search`.
 */
export const COUNT_OPERATION = defineOperation(
  'count',
  Schema.Struct({
    query: Schema.String.annotate({
      description: "The query in the tracker's own query language, such as JQL for Jira.",
      examples: ['project = SHOP AND status = "In Review"'],
    }),
  }),
  Schema.Struct({
    count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({
      description: 'The number of issues that match the query.',
    }),
  }),
);

/**
 * `search`: one page of the issues that match a query, `{query, fields[], limit, cursor?}` → `{issues[], next_cursor}`;
 * the next page is asked for with the `cursor` the last one gave, and the last page has no `next_cursor` (absent or
 * `null`).
 */
export const SEARCH_OPERATION = defineOperation(
  'search',
  Schema.Struct({
    cursor: Schema.OptionFromOptionalKey(
      Schema.String.annotate({
        examples: ['eyJzdGFydEF0Ijo1MH0'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: 'The `next_cursor` the previous page gave; absent for the first page.',
      }),
    ),
    fields: Schema.Array(
      Schema.String.annotate({
        examples: ['labels'],
      }),
    ).annotate({
      description: 'The names of the tracker-specific fields the caller also needs.',
    }),
    limit: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: 'The most issues the page holds.',
      examples: [50],
    }),
    query: Schema.String.annotate({
      description: "The query in the tracker's own query language, such as JQL for Jira.",
      examples: ['project = SHOP AND status = "In Review"'],
    }),
  }),
  Schema.Struct({
    issues: Schema.Array(TrackerIssueSchema).annotate({
      description: 'The issues of the page.',
    }),
    nextCursor: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['eyJzdGFydEF0IjoxMDB9'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: 'The cursor that asks for the next page; absent or `null` on the last page.',
      }),
    ),
  }).pipe(
    Schema.encodeKeys({
      nextCursor: 'next_cursor',
    }),
  ),
);

/**
 * An empty object, the input or output of an operation that has nothing to say; a record of no values, since the JSON
 * Schema of an empty struct reads "anything but null".
 */
export const NothingSchema = Schema.Record(Schema.String, Schema.Never);

/**
 * `capabilities` of a tracker, `{}` → `{operations[], key_pattern, issue_url_template, mcp_write_tools[],
 * cli_write_patterns[], create_patterns[]}`: the same operation every adapter answers, read with the fields a tracker
 * adds.
 */
export const TRACKER_CAPABILITIES_OPERATION = defineOperation('capabilities', NothingSchema, TrackerCapabilitiesSchema);

/**
 * `get_issue`: one issue, `{key, fields[]}` → `{key, title, status, type, assignee, description_md, parent, links[]}`;
 * `fields` names the tracker-specific fields the caller also needs. An issue that does not exist is refused as
 * `not_found`.
 */
export const GET_ISSUE_OPERATION = defineOperation(
  'get_issue',
  Schema.Struct({
    fields: Schema.Array(
      Schema.String.annotate({
        examples: ['labels'],
      }),
    ).annotate({
      description: 'The names of the tracker-specific fields the caller also needs.',
    }),
    key: Schema.String.annotate({
      description: 'The key of the issue to read.',
      examples: ['SHOP-123'],
    }),
  }),
  IssueDetailsSchema,
);

/**
 * `get_comments`: every comment on an issue, oldest first, `{key}` → `{comments[]}`, each `{author, created_at,
 * body_md}`. An issue that does not exist is refused as `not_found`.
 */
export const GET_COMMENTS_OPERATION = defineOperation(
  'get_comments',
  Schema.Struct({
    key: Schema.String.annotate({
      description: 'The key of the issue whose comments to read.',
      examples: ['SHOP-123'],
    }),
  }),
  Schema.Struct({
    comments: Schema.Array(IssueCommentSchema).annotate({
      description: 'The comments of the issue, oldest first.',
    }),
  }),
);

/**
 * `create_issue`: a new issue, `{project, type, title, description_md, parent?, fields}` → `{key, url}`.
 */
export const CREATE_ISSUE_OPERATION = defineOperation(
  'create_issue',
  Schema.Struct({
    descriptionMd: Schema.String.annotate({
      description: 'The description of the new issue as Markdown.',
      examples: ['The cart total ignores the discount code.'],
    }),
    fields: IssueFieldsSchema.annotate({
      description: 'The values of the tracker-specific fields to set on the new issue, by name.',
    }),
    parent: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['SHOP-100'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: 'The key of the parent of the new issue; absent or `null` for an issue without one.',
      }),
    ),
    project: Schema.String.annotate({
      description: 'The key of the project to create the issue in.',
      examples: ['SHOP'],
    }),
    title: Schema.String.annotate({
      description: 'The title of the new issue.',
      examples: ['Fix the checkout total'],
    }),
    type: Schema.String.annotate({
      description: 'The name of the type of the new issue.',
      examples: ['Bug'],
    }),
  }).pipe(
    Schema.encodeKeys({
      descriptionMd: 'description_md',
    }),
  ),
  Schema.Struct({
    key: Schema.String.annotate({
      description: 'The key of the new issue.',
      examples: ['SHOP-123'],
    }),
    url: Schema.String.annotate({
      description: 'The URL of the new issue.',
      examples: ['https://acme.atlassian.net/browse/SHOP-123'],
    }),
  }),
);

/**
 * `update`: sets fields of an issue, `{key, fields}` → `{}`.
 */
export const UPDATE_OPERATION = defineOperation(
  'update',
  Schema.Struct({
    fields: IssueFieldsSchema.annotate({
      description: 'The values to set, by the tracker-specific names of the fields.',
    }),
    key: Schema.String.annotate({
      description: 'The key of the issue to update.',
      examples: ['SHOP-123'],
    }),
  }),
  NothingSchema,
);

/**
 * `transition`: moves an issue to the status of the given name, `{key, to}` → `{status}`, the status it then has.
 */
export const TRANSITION_OPERATION = defineOperation(
  'transition',
  Schema.Struct({
    key: Schema.String.annotate({
      description: 'The key of the issue to move.',
      examples: ['SHOP-123'],
    }),
    to: Schema.String.annotate({
      description: 'The name of the status to move the issue to.',
      examples: ['In Review'],
    }),
  }),
  Schema.Struct({
    status: IssueStatusSchema.annotate({
      description: 'The status the issue has after the move.',
    }),
  }),
);
