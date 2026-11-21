import { Array, Effect, Option, type Schema, Stream } from 'effect';

import type { ObjectBody, ObjectBucket, ObjectListing, ObjectListOptions, ObjectReadOptions, ObjectVersion, ObjectWriteCondition } from '#src/shared/api/object-bucket.ts';
import type { StoredRecord } from '#src/shared/api/stored-record.ts';
import { io } from '#src/shared/lib/studio-io.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import type { Page } from '#src/shared/model/operation.ts';
import { OperationError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Keys listed per page while removing a prefix, and deleted per batched R2 call (R2 accepts up to 1000).
 */
const REMOVE_PAGE_SIZE = 100;

/**
 * Maximum number of R2 calls one storage operation runs in parallel.
 * Matches the six simultaneous connections a Worker invocation may hold open.
 */
const STORAGE_CONCURRENCY = 6;

/**
 * Pagination options of {@link UserStorage.list}.
 */
interface ListOptions {
  readonly cursor?: string;
  readonly limit?: number;
}

/**
 * One JSON record to store: its user-relative path, the codec that encodes it, the value and an optional R2
 * precondition.
 */
interface RecordWrite<Value> {
  readonly onlyIf?: ObjectWriteCondition;
  readonly path: string;
  readonly record: StoredRecord<Value>;
  readonly value: Value;
}

/**
 * The cursor the next page starts after, or none when the page completed the listing.
 */
const nextCursor = (page: ObjectListing): Option.Option<string> => {
  if (!page.truncated || page.cursor === '') {
    return Option.none();
  }

  return Option.some(page.cursor);
};

/**
 * The listing options that continue after a page, or none when the page completed the listing.
 */
const nextPageOptions = (options: ObjectListOptions, page: ObjectListing): Option.Option<ObjectListOptions> => {
  return Option.map(nextCursor(page), (cursor) => {
    return {
      ...options,
      cursor,
    };
  });
};

/**
 * The keys listed on one page.
 */
const listedKeys = (page: ObjectListing) => {
  return Array.map(page.objects, (object) => {
    return object.key;
  });
};

/**
 * Reads the object at a full bucket key, or none when it does not exist.
 */
const getObject = (bucket: ObjectBucket, key: string, options?: ObjectReadOptions) => {
  return io(() => {
    return bucket.get(key, options);
  }).pipe(Effect.map(Option.fromNullOr));
};

/**
 * Parses an object's JSON body with its record codec.
 * Unreadable or invalid data fails as an OperationError instead of leaking the parse error.
 */
const decodeRecord = Effect.fn('UserStorage.decodeRecord')(
  function* <Value>(object: ObjectBody, record: StoredRecord<Value>): Effect.fn.Return<Value, Schema.SchemaError | StudioFailure> {
    const json = yield* io(() => {
      return object.json();
    });

    return yield* record.decode(json);
  },
  Effect.mapError((cause) => {
    return OperationError.make({
      cause,
      message: 'Saved Studio data is invalid',
    });
  }),
);

/**
 * Reads and decodes the JSON record at a full bucket key, or none when it does not exist.
 */
const readRecord = Effect.fnUntraced(function* <Value>(bucket: ObjectBucket, key: string, record: StoredRecord<Value>): Effect.fn.Return<Option.Option<Value>, StudioFailure> {
  const object = yield* getObject(bucket, key);

  return yield* Effect.transposeOption(
    Option.map(object, (found) => {
      return decodeRecord(found, record);
    }),
  );
});

/**
 * Lists one page of keys under a full bucket key prefix.
 */
const listPage = (bucket: ObjectBucket, options: ObjectListOptions) => {
  return io(() => {
    return bucket.list(options);
  });
};

/**
 * Reads one page of JSON records listed with the given options, in key order.
 * Records deleted between listing and reading are skipped; the last page has no `cursor`.
 */
const listRecords = Effect.fn('UserStorage.listRecords')(function* <Value>(bucket: ObjectBucket, options: ObjectListOptions, record: StoredRecord<Value>): Effect.fn.Return<Page<Value>, StudioFailure> {
  const page = yield* listPage(bucket, options);

  const items = yield* Effect.forEach(
    page.objects,
    (entry) => {
      return readRecord(bucket, entry.key, record);
    },
    {
      concurrency: STORAGE_CONCURRENCY,
    },
  );

  return {
    items: Array.getSomes(items),
    nextCursor: nextCursor(page),
  };
});

/**
 * Encodes a value with its record codec as a JSON record at a full bucket key and resolves the written object, or none
 * when the optional R2 precondition fails.
 */
const writeRecord = Effect.fn('UserStorage.writeRecord')(function* <Value>(
  bucket: ObjectBucket,
  key: string,
  { onlyIf, record, value }: RecordWrite<Value>,
): Effect.fn.Return<Option.Option<ObjectVersion>, StudioFailure> {
  const text = yield* record.encode(value).pipe(
    Effect.mapError((cause) => {
      return OperationError.make({
        cause,
        message: 'Studio data could not be saved',
      });
    }),
  );

  const written = yield* io(() => {
    return bucket.put(key, text, {
      httpMetadata: {
        contentType: 'application/json',
      },
      onlyIf,
    });
  });

  return Option.fromNullOr(written);
});

/**
 * Deletes the objects at one or more full bucket keys in a single R2 call.
 */
const deleteObjects = (bucket: ObjectBucket, keys: readonly string[] | string) => {
  return io(() => {
    return bucket.delete(keys);
  });
};

/**
 * Every key under a full bucket key prefix, listed page by page as the stream is consumed.
 * R2 lists at most a page per call, so large prefixes take several listing calls.
 */
const keysUnder = (bucket: ObjectBucket, prefix: string) => {
  const firstPage: ObjectListOptions = {
    limit: REMOVE_PAGE_SIZE,
    prefix,
  };

  return Stream.paginate(firstPage, (options) => {
    return Effect.map(listPage(bucket, options), (page) => {
      return [listedKeys(page), nextPageOptions(options, page)] as const;
    });
  });
};

/**
 * One user's slice of the R2 bucket, addressed by paths relative to that user's root.
 * Every key is prefixed with `users/<userId>/`, so one user can never address another user's data.
 */
export class UserStorage {
  /**
   * The shared bucket that holds every user's data.
   */
  readonly #bucket: ObjectBucket;

  /**
   * Key prefix of this user's slice, ending in a slash.
   */
  readonly #root: string;

  /**
   * Scopes the shared bucket to the authenticated user's key prefix.
   */
  constructor(bucket: ObjectBucket, userId: string) {
    this.#bucket = bucket;
    this.#root = `users/${userId}/`;
  }

  /**
   * Reads a stored binary object, optionally a byte range of it, or none when it does not exist.
   */
  blob(path: string, options?: ObjectReadOptions) {
    return getObject(this.#bucket, this.key(path), options);
  }

  /**
   * Parses an object's JSON body with its record codec, failing as an OperationError when it is unreadable or invalid.
   */
  decode<Value>(object: ObjectBody, record: StoredRecord<Value>) {
    return decodeRecord(object, record);
  }

  /**
   * The full bucket key of a user-relative path.
   */
  key(path: string) {
    return this.#root + path;
  }

  /**
   * Reads one page of JSON records under a path, in key order; `cursor` is null on the last page.
   */
  list<Value>(path: string, record: StoredRecord<Value>, options: ListOptions = {}) {
    return listRecords(
      this.#bucket,
      {
        ...options,
        prefix: this.key(path),
      },
      record,
    );
  }

  /**
   * Reads an object's size and HTTP metadata without its body, or none when it does not exist.
   */
  metadata(path: string) {
    return io(() => {
      return this.#bucket.head(this.key(path));
    }).pipe(Effect.map(Option.fromNullOr));
  }

  /**
   * Stores image bytes with their MIME type as the object's content type.
   */
  putBlob(path: string, image: ImageBytes) {
    return io(() => {
      return this.#bucket.put(this.key(path), image.data, {
        httpMetadata: {
          contentType: image.mime,
        },
      });
    }).pipe(Effect.asVoid);
  }

  /**
   * Reads and decodes one JSON record, or none when it does not exist.
   */
  read<Value>(path: string, record: StoredRecord<Value>) {
    return readRecord(this.#bucket, this.key(path), record);
  }

  /**
   * Deletes one object; deleting a missing object succeeds.
   */
  remove(path: string) {
    return deleteObjects(this.#bucket, this.key(path));
  }

  /**
   * Deletes every object under a path, one batched R2 delete per page of listed keys.
   */
  removePrefix(path: string) {
    return keysUnder(this.#bucket, this.key(path)).pipe(
      Stream.grouped(REMOVE_PAGE_SIZE),
      Stream.runForEach((keys) => {
        return deleteObjects(this.#bucket, keys);
      }),
    );
  }

  /**
   * Stores a value as a JSON record under its path, or resolves none when the optional R2 precondition fails.
   */
  write<Value>(write: RecordWrite<Value>) {
    return writeRecord(this.#bucket, this.key(write.path), write);
  }
}
