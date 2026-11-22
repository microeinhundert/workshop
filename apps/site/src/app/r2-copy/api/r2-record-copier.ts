import { Array, Effect, Option, Struct } from 'effect';

import { copiedRecordRow } from '#src/app/r2-copy/api/copied-record-rows.ts';
import { type ReadProgress, SqlR2CopyProgress } from '#src/app/r2-copy/api/sql-r2-copy-progress.ts';
import { advanceProgress, progressView, type StoredR2CopyProgress } from '#src/app/r2-copy/model/r2-copy-progress.ts';
import type { R2Copier } from '#src/app/r2-copy/model/r2-copy.ts';
import { recordKeyOf, USERS_PREFIX } from '#src/app/r2-copy/model/r2-record-keys.ts';
import { recordCopyOf } from '#src/app/r2-copy/model/record-copy.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { ObjectBucket, ObjectListing } from '#src/shared/api/object-bucket.ts';
import { failure, io } from '#src/shared/lib/studio-io.ts';

/**
 * Bucket keys listed per page, image keys included, so one request reads at most this many records.
 */
export const R2_COPY_PAGE_SIZE = 20;

/**
 * Maximum number of R2 reads one page runs in parallel, matching the six simultaneous connections a Worker
 * invocation may hold open.
 */
const STORAGE_CONCURRENCY = 6;

/**
 * The cursor the next page continues after, or none when the page completed the listing.
 */
export const nextCursor = (listing: ObjectListing): Option.Option<string> => {
  if (!listing.truncated || listing.cursor === '') {
    return Option.none();
  }

  return Option.some(listing.cursor);
};

/**
 * Copies the JSON records of every user from the bucket into the database, one bounded page of bucket keys per call.
 * Each page's rows and the progress after it are written in one atomic batch, so an interrupted copy resumes at the
 * first page it did not finish and counts no record twice. Rows are only inserted, never replaced, and the bucket is
 * only read.
 */
export class R2RecordCopier implements Pick<R2Copier, 'copyPage'> {
  readonly bucket: ObjectBucket;

  /**
   * Copies the record at a bucket key, or none when the key holds image bytes or its object was removed after the
   * listing. A failed read fails the page, so its batch never runs and a later request reads the record again.
   */
  readonly copyOf = Effect.fnUntraced(
    {
      self: this,
    },
    function* (key: string) {
      const recordKey = recordKeyOf(key);

      if (Option.isNone(recordKey)) {
        return Option.none();
      }

      const object = yield* io(() => {
        return this.bucket.get(key);
      }).pipe(Effect.map(Option.fromNullOr));

      if (Option.isNone(object)) {
        return Option.none();
      }

      const content = yield* io(() => {
        return object.value.text();
      });

      return Option.some(recordCopyOf(key, recordKey.value, content));
    },
  );

  readonly database: RecordDatabase;

  readonly progress: SqlR2CopyProgress;

  /**
   * Copies the page after the progress's cursor and stores its rows together with the progress after it.
   */
  readonly copyNextPage = Effect.fnUntraced(
    {
      self: this,
    },
    function* (from: ReadProgress) {
      const listing = yield* this.listPage(from.progress);

      const copies = yield* Effect.forEach(
        listing.objects,
        ({ key }) => {
          return this.copyOf(key);
        },
        {
          concurrency: STORAGE_CONCURRENCY,
        },
      );

      const recordCopies = Array.getSomes(copies);

      const rows = yield* Effect.forEach(Array.getSomes(Array.map(recordCopies, Struct.get('copied'))), copiedRecordRow(this.database.sql), {
        concurrency: 1,
      });

      const progressRow = yield* this.progress.write(from, advanceProgress(from.progress, recordCopies, nextCursor(listing)));

      yield* this.database.atomically([...rows, progressRow]);
    },
  );

  /**
   * Copies the next page unless every page is copied, and answers the progress as stored afterwards.
   */
  readonly copyPage = Effect.gen(
    {
      self: this,
    },
    function* () {
      const from = yield* this.progress.read;

      if (!from.progress.isDone) {
        yield* this.copyNextPage(from);
      }

      const after = yield* this.progress.read;

      return progressView(after.progress);
    },
  ).pipe(Effect.mapError(failure), Effect.withSpan('R2Copier.copyPage'));

  /**
   * Copies from the given bucket into the given database.
   */
  constructor(bucket: ObjectBucket, database: RecordDatabase) {
    this.bucket = bucket;
    this.database = database;
    this.progress = new SqlR2CopyProgress(database.sql);
  }

  /**
   * Lists the page of every user's bucket keys after the progress's cursor.
   */
  listPage(progress: StoredR2CopyProgress) {
    return io(() => {
      return this.bucket.list({
        ...Struct.pick(progress, ['cursor']),
        limit: R2_COPY_PAGE_SIZE,
        prefix: USERS_PREFIX,
      });
    });
  }
}
