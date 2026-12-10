import { Array, DateTime, Effect, Function, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { listingCursor, ListingDirectionSchema, ListingFromSchema, ListingPositionSchema, requireListingPosition } from '#src/features/generations/api/listing-cursor.ts';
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
 * Where a listing continues: from a position towards older or newer entries, or from its start.
 */
export const ListingAfterSchema = Schema.Option(ListingFromSchema);

/**
 * What a listing's start says of the way it goes.
 */
interface ListingWay {
  readonly direction?: typeof ListingDirectionSchema.Type;
}

/**
 * Whether a listing continues towards newer entries, whose rows it reads oldest first.
 */
const goesNewer = (after: Option.Option<ListingWay>) => {
  return Option.exists(after, (position) => {
    return position.direction === 'newer';
  });
};

/**
 * The comparison that keeps the entries a listing continues to: older than its position, or newer while it goes
 * towards newer entries.
 */
const comparisonOf = (sql: SqlClient, after: Option.Option<ListingWay>) => {
  if (goesNewer(after)) {
    return sql.literal('>');
  }

  return sql.literal('<');
};

/**
 * The direction a listing reads its rows in: newest first, or oldest first while it goes towards newer entries.
 */
const directionOf = (sql: SqlClient, after: Option.Option<ListingWay>) => {
  if (goesNewer(after)) {
    return sql.literal('ASC');
  }

  return sql.literal('DESC');
};

/**
 * The condition that continues a listing, ordered by its time column and then by key, from its position: the entries
 * after it, or before it when the listing goes towards newer ones; none at the listing's start.
 */
export const rowsAfter = (sql: SqlClient, timeColumn: string, after: typeof ListingAfterSchema.Encoded) => {
  return Option.toArray(
    Option.map(after, (position) => {
      return sql`(${sql(timeColumn)}, draft_id, request_id) ${comparisonOf(sql, after)} (${position.time}, ${position.draftId}, ${position.requestId})`;
    }),
  );
};

/**
 * The order a listing reads its rows in: newest first and ties by key, or oldest first while it goes towards newer
 * entries, so the page is the entries next to its position.
 */
export const rowsOrder = (sql: SqlClient, timeColumn: string, after: typeof ListingAfterSchema.Encoded) => {
  const direction = directionOf(sql, after);

  return sql`ORDER BY ${sql(timeColumn)} ${direction}, draft_id ${direction}, request_id ${direction}`;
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
 * The cursor of the page that continues from a row towards older entries.
 */
const olderCursor = (row: ListingRow) => {
  return listingCursor(Struct.pick(row, ['draftId', 'requestId', 'time']));
};

/**
 * The cursor of the page that continues from a row towards newer entries.
 */
const newerCursor = (row: ListingRow) => {
  return listingCursor(
    Struct.assign(Struct.pick(row, ['draftId', 'requestId', 'time']), {
      direction: ListingDirectionSchema.make('newer'),
    }),
  );
};

/**
 * The rows a page shows, newest first: a page of rows read oldest first is turned around.
 */
const shownRows = (rows: readonly ListingRow[], after: Option.Option<ListingWay>) => {
  const page = Array.take(rows, PAGE_LIMIT);

  if (goesNewer(after)) {
    return Array.reverse(page);
  }

  return page;
};

/**
 * Whether newer rows precede a page: one that went towards newer entries read more rows than it shows; one that
 * started at a position has the entries it came from before it, and one that started at the newest has none.
 */
const hasNewerRows = (rows: readonly ListingRow[], after: Option.Option<ListingWay>) => {
  if (goesNewer(after)) {
    return rows.length > PAGE_LIMIT;
  }

  return Option.isSome(after);
};

/**
 * One page of listing rows: at most a page of cards as they stand now, the cursor of the next, older page when older
 * rows follow, and the cursor of the previous, newer page when newer rows precede it. A page that went towards newer
 * entries always has older ones after it, the entries it came from.
 */
export const pageOf = Effect.fnUntraced(function* (rows: readonly ListingRow[], after: Option.Option<ListingWay>) {
  const now = yield* DateTime.now;
  const items = shownRows(rows, after);
  const hasOlder = goesNewer(after) || rows.length > PAGE_LIMIT;
  const olderRow = Option.filter(Array.last(items), Function.constant(hasOlder));
  const newerRow = Option.filter(Array.head(items), Function.constant(hasNewerRows(rows, after)));

  const page: Page<ListedCard> = {
    items: Array.map(items, rowCard(now)),
    nextCursor: yield* Effect.transposeOption(Option.map(olderRow, olderCursor)),
    previousCursor: yield* Effect.transposeOption(Option.map(newerRow, newerCursor)),
  };

  return page;
});

/**
 * The stored position a listing continues after: the decoded cursor the page starts after, or none at the listing's
 * start.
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
