import { Schema } from 'effect';

import { IssueDetailsSchema, IssueFieldsSchema, IssueStatusSchema, LinkIdSchema, TrackerCapabilitiesSchema } from '#src/features/tracker/model/tracker-records.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * An issue of a tracker as the kit reads it so far: its key, such as `T-1`. An operation that needs more fields adds
 * them here; decoding ignores the fields it does not name.
 */
export const TrackerIssueSchema = Schema.Struct({
  key: Schema.String,
});

/**
 * `count` (optional): how many issues match a query, `{query}` → `{count}`. Without it the kit pages through `search`.
 */
export const COUNT_OPERATION = defineOperation(
  'count',
  Schema.Struct({
    query: Schema.String,
  }),
  Schema.Struct({
    count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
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
    cursor: Schema.OptionFromOptionalKey(Schema.String),
    fields: Schema.Array(Schema.String),
    limit: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    query: Schema.String,
  }),
  Schema.Struct({
    issues: Schema.Array(TrackerIssueSchema),
    nextCursor: Schema.OptionFromOptionalNullOr(Schema.String),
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
const NothingSchema = Schema.Record(Schema.String, Schema.Never);

/**
 * `capabilities` of a tracker, `{}` → `{operations[], key_pattern, issue_url_template, mcp_write_tools[],
 * cli_write_patterns[], create_patterns[]}`: the same operation every adapter answers, read with the fields a tracker adds.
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
    fields: Schema.Array(Schema.String),
    key: Schema.String,
  }),
  IssueDetailsSchema,
);

/**
 * `create_issue`: a new issue, `{project, type, title, description_md, parent?, fields}` → `{key, url}`.
 */
export const CREATE_ISSUE_OPERATION = defineOperation(
  'create_issue',
  Schema.Struct({
    descriptionMd: Schema.String,
    fields: IssueFieldsSchema,
    parent: Schema.OptionFromOptionalNullOr(Schema.String),
    project: Schema.String,
    title: Schema.String,
    type: Schema.String,
  }).pipe(
    Schema.encodeKeys({
      descriptionMd: 'description_md',
    }),
  ),
  Schema.Struct({
    key: Schema.String,
    url: Schema.String,
  }),
);

/**
 * `update`: sets fields of an issue, `{key, fields}` → `{}`.
 */
export const UPDATE_OPERATION = defineOperation(
  'update',
  Schema.Struct({
    fields: IssueFieldsSchema,
    key: Schema.String,
  }),
  NothingSchema,
);

/**
 * `transition`: moves an issue to the status of the given name, `{key, to}` → `{status}`, the status it then has.
 */
export const TRANSITION_OPERATION = defineOperation(
  'transition',
  Schema.Struct({
    key: Schema.String,
    to: Schema.String,
  }),
  Schema.Struct({
    status: IssueStatusSchema,
  }),
);

/**
 * The input of `link` that adds a link: the issue `from` stands in the relation `type` to the issue `to`.
 */
export const AddLinkSchema = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  type: Schema.String,
});

/**
 * The input of `link` that removes the link of the given id.
 */
export const RemoveLinkSchema = Schema.Struct({
  remove: LinkIdSchema,
});

/**
 * `link`: adds a link between two issues, `{from, to, type}`, or removes one, `{remove: id}` → `{}`.
 */
export const LINK_OPERATION = defineOperation('link', Schema.Union([AddLinkSchema, RemoveLinkSchema]), NothingSchema);
