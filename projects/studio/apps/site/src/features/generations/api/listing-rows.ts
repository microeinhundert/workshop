import { Array, DateTime, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { listingCursor, ListingPositionSchema, requireListingPosition } from '#src/features/generations/api/listing-cursor.ts';
import { generationCard, groupCard, type ListedCard, ListedGenerationSchema, ListedGroupSchema } from '#src/features/generations/model/listed-generations.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';
import type { Page } from '#src/shared/model/operation.ts';

/**
 * Records listed per page, the same for every listing and a draft's history.
 */
const PAGE_LIMIT = 50;

/**
 * Rows a listing reads for one page: a page and one more, whose presence says that another page follows.
 */
export const ROWS_PER_PAGE = PAGE_LIMIT + 1;

/**
 * Where a listing continues: after a position, or from its start.
 */
export const ListingAfterSchema = Schema.Option(ListingPositionSchema);

/**
 * The condition that continues a listing, ordered newest first by its time column and then by key, after its
 * position: none at the listing's start.
 */
export const rowsAfter = (sql: SqlClient, timeColumn: string, after: typeof ListingAfterSchema.Encoded) => {
  return Option.toArray(
    Option.map(after, (position) => {
      return sql`(${sql(timeColumn)}, draft_id, request_id) < (${position.time}, ${position.draftId}, ${position.requestId})`;
    }),
  );
};

/**
 * Where a library listing continues and the words the prompts it lists must hold: a listing's position, and the search,
 * if any.
 */
export const LibraryRowsRequestSchema = Schema.Struct({
  after: ListingAfterSchema,
  search: Schema.Option(LibrarySearchSchema),
});

/**
 * The condition that keeps the rows whose prompt holds the searched words, whatever their case: none without a search.
 * The words are a bound parameter, and `instr` compares them as plain text, so a `%` or `_` in them matches itself and
 * the words need no escaping, which a `LIKE` pattern would (and which D1 limits to 50 bytes).
 */
export const rowsMatching = (sql: SqlClient, search: typeof LibraryRowsRequestSchema.Encoded.search) => {
  return Option.toArray(
    Option.map(search, (words) => {
      return sql`instr(lower(json_extract(body, '$.input.prompt')), lower(${words})) > 0`;
    }),
  );
};

/**
 * A listed group's row: its card fields decoded from its body, with the position a listing continues after.
 */
const GroupRowSchema = Schema.Struct({
  ...ListingPositionSchema.fields,
  body: Schema.fromJsonString(ListedGroupSchema),
  kind: Schema.Literal('group'),
});

/**
 * A listed generation's row: its card fields decoded from its body, with the position a listing continues after.
 */
const GenerationRowSchema = Schema.Struct({
  ...ListingPositionSchema.fields,
  body: Schema.fromJsonString(ListedGenerationSchema),
  kind: Schema.Literal('generation'),
});

/**
 * A row a listing reads, told apart by its `kind` column: a selected `body`, its keys and its ordering `time`.
 */
export const ListingRowSchema = Schema.Union([GroupRowSchema, GenerationRowSchema]).pipe(Schema.toTaggedUnion('kind'));

/**
 * A row a listing reads.
 */
type ListingRow = typeof ListingRowSchema.Type;

/**
 * The card a listing shows for a row at a time.
 */
const rowCard = (now: DateTime.Utc) => {
  return ListingRowSchema.match({
    generation: (row) => {
      return generationCard(row.body, now);
    },
    group: (row) => {
      return groupCard(row.body, now);
    },
  });
};

/**
 * One page of listing rows: at most a page of cards as they stand now, and the cursor after the last one when more
 * rows follow.
 */
export const pageOf = Effect.fnUntraced(function* (rows: readonly ListingRow[]) {
  const now = yield* DateTime.now;
  const items = Array.take(rows, PAGE_LIMIT);

  const last = Option.filter(Array.last(items), () => {
    return rows.length > PAGE_LIMIT;
  });

  const page: Page<ListedCard> = {
    items: Array.map(items, rowCard(now)),
    nextCursor: yield* Effect.transposeOption(
      Option.map(last, (row) => {
        return listingCursor(Struct.pick(row, ['draftId', 'requestId', 'time']));
      }),
    ),
  };

  return page;
});

/**
 * The stored position a listing continues after: the decoded cursor the page starts after, or none at the listing's start.
 */
export const listingAfter = (start: ListingStart) => {
  return domain(() => {
    return requireListingPosition(start.cursor);
  });
};

/**
 * The request of a library listing from where its page starts: the stored position it continues after, or none at the
 * listing's start, and the words the prompts must hold, if any.
 */
export const libraryRowsRequest = (start: LibraryStart) => {
  return Effect.map(listingAfter(start), (after) => {
    return {
      after,
      search: Option.fromUndefinedOr(start.search),
    };
  });
};
