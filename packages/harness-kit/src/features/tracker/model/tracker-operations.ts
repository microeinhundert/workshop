import { Schema } from 'effect';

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
