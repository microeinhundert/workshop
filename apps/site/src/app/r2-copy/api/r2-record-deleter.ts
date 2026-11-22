import { Array, Effect, Option, Struct } from 'effect';

import { nextCursor } from '#src/app/r2-copy/api/r2-record-copier.ts';
import type { R2Copier } from '#src/app/r2-copy/model/r2-copy.ts';
import { type R2DeletionPage, type R2DeletionQuery, recordCountsOf } from '#src/app/r2-copy/model/r2-record-deletion.ts';
import { type R2RecordKey, recordKeyOf, USERS_PREFIX } from '#src/app/r2-copy/model/r2-record-keys.ts';
import type { ObjectBucket, ObjectListing } from '#src/shared/api/object-bucket.ts';
import { failure, io } from '#src/shared/lib/studio-io.ts';

/**
 * Bucket keys listed per page, image keys included; R2 lists and deletes up to 1000 keys per call.
 */
export const R2_DELETION_PAGE_SIZE = 500;

/**
 * A listed bucket key that names an R2 JSON record, with the record it names.
 */
interface ListedRecord {
  readonly key: string;
  readonly record: R2RecordKey;
}

/**
 * The listed keys that name an R2 JSON record by its exact key shape (`recordKeyOf`); image keys in the same folders
 * are left out.
 */
const listedRecords = (listing: ObjectListing): readonly ListedRecord[] => {
  return Array.getSomes(
    Array.map(listing.objects, ({ key }) => {
      return Option.map(recordKeyOf(key), (record) => {
        return {
          key,
          record,
        };
      });
    }),
  );
};

/**
 * The cursor field of a page: the cursor the next page continues after, absent when the page completed the listing.
 */
const nextCursorField = (listing: ObjectListing) => {
  return Option.match(nextCursor(listing), {
    onNone: () => {
      return {};
    },
    onSome: (cursor) => {
      return {
        nextCursor: cursor,
      };
    },
  });
};

/**
 * The listing options of the page a query asks for.
 */
const listOptions = (query: R2DeletionQuery) => {
  return Struct.assign(
    {
      limit: R2_DELETION_PAGE_SIZE,
      prefix: USERS_PREFIX,
    },
    Struct.pick(query, ['cursor']),
  );
};

/**
 * Lists the bucket page by page and answers the R2 JSON record keys of each page, deleting exactly those keys when
 * the query asks to delete. Keys are matched by their exact record shape, never by prefix, so the image bytes that
 * share the users' folders stay.
 */
export class R2RecordDeleter implements Pick<R2Copier, 'deletePage'> {
  readonly bucket: ObjectBucket;

  /**
   * Lists the page after the query's cursor, deletes its record keys in one call when the query asks to delete, and
   * answers the page.
   */
  readonly deletePage = Effect.fn('R2RecordDeleter.deletePage')(
    {
      self: this,
    },
    function* (query: R2DeletionQuery) {
      const listing = yield* io(() => {
        return this.bucket.list(listOptions(query));
      });

      const records = listedRecords(listing);
      const keys = Array.map(records, Struct.get('key'));

      const deletes = query.mode === 'delete';

      if (deletes && Array.isReadonlyArrayNonEmpty(keys)) {
        yield* io(() => {
          return this.bucket.delete(keys);
        });
      }

      const page: R2DeletionPage = Struct.assign(
        {
          counts: recordCountsOf(Array.map(records, Struct.get('record'))),
          isDeleted: deletes,
          keys,
        },
        nextCursorField(listing),
      );

      return page;
    },
    Effect.mapError(failure),
  );

  /**
   * Deletes from the given bucket.
   */
  constructor(bucket: ObjectBucket) {
    this.bucket = bucket;
  }
}
