import { Array, Effect, Option, Predicate, Schema } from 'effect';

import type { ObjectBody, ObjectBucket, ObjectListOptions, ObjectReadOptions, ObjectWriteCondition } from '@/shared/api/object-bucket';
import { io } from '@/shared/lib/effects';
import { OperationError } from '@/shared/model/errors';
import type { Operation } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/schemas';

/**
 * Keys listed per page while removing a prefix, bounding how many deletions run per round.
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
 * One JSON record to store: its user-relative path, the schema that encodes it, the value and an optional R2
 * precondition.
 */
interface RecordWrite<Value> {
  readonly onlyIf?: ObjectWriteCondition;
  readonly path: string;
  readonly schema: Schema.Codec<Value, unknown>;
  readonly value: Value;
}

/**
 * Listing options of one removal round: a bounded page under the prefix, continuing after the cursor when there is one.
 */
const removalPageOptions = (prefix: string, cursor: Option.Option<string>): ObjectListOptions => {
  const firstPage = { limit: REMOVE_PAGE_SIZE, prefix };

  if (Option.isNone(cursor)) {
    return firstPage;
  }

  return { ...firstPage, cursor: cursor.value };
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
   * Reads a stored binary object, optionally a byte range of it, or null when it does not exist.
   */
  blob(path: string, options?: ObjectReadOptions) {
    return this.#getObject(this.key(path), options);
  }

  /**
   * Parses an object's JSON body with a schema.
   * Unreadable or invalid data fails as an OperationError instead of leaking the parse error.
   */
  decode<Value>(object: ObjectBody, schema: Schema.Codec<Value, unknown>) {
    return Effect.gen(function* () {
      const json = yield* io(async () => {
        return await object.json();
      });

      return yield* Schema.decodeUnknownEffect(schema)(json);
    }).pipe(
      Effect.mapError((cause) => {
        return OperationError.make({ cause, message: 'Saved Studio data is invalid' });
      }),
    );
  }

  /**
   * The full bucket key of a user-relative path.
   */
  key(path: string) {
    return this.#root + path;
  }

  /**
   * Reads one page of JSON records under a path, in key order.
   * Records deleted between listing and reading are skipped; `cursor` is null on the last page.
   */
  list<Value>(path: string, schema: Schema.Codec<Value, unknown>, options: ListOptions = {}) {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.#listPage({ ...options, prefix: this.key(path) });

      const items = yield* Effect.forEach(
        page.objects,
        (entry) => {
          return this.#readObject(entry.key, schema);
        },
        { concurrency: STORAGE_CONCURRENCY },
      );

      return {
        cursor: page.truncated ? page.cursor : null,
        items: Array.filter(items, Predicate.isNotNull),
      };
    });
  }

  /**
   * Reads an object's size and HTTP metadata without its body, or null when it does not exist.
   */
  metadata(path: string) {
    return io(async () => {
      return await this.#bucket.head(this.key(path));
    });
  }

  /**
   * Stores image bytes with their MIME type as the object's content type.
   */
  putBlob(path: string, image: ImageBytes) {
    return io(async () => {
      return await this.#bucket.put(this.key(path), image.data, { httpMetadata: { contentType: image.mime } });
    }).pipe(Effect.asVoid);
  }

  /**
   * Reads and decodes one JSON record, or null when it does not exist.
   */
  read<Value>(path: string, schema: Schema.Codec<Value, unknown>) {
    return this.#readObject(this.key(path), schema);
  }

  /**
   * Deletes one object; deleting a missing object succeeds.
   */
  remove(path: string) {
    return this.#deleteObject(this.key(path));
  }

  /**
   * Deletes every object under a path, page by page.
   */
  removePrefix(path: string) {
    return this.#removePages(this.key(path), Option.none());
  }

  /**
   * Encodes a value with its schema as a JSON record and resolves the written object, or null when the
   * optional R2 precondition fails.
   */
  write<Value>({ onlyIf, path, schema, value }: RecordWrite<Value>) {
    return Effect.gen({ self: this }, function* () {
      const text = yield* Schema.encodeEffect(Schema.fromJsonString(schema))(value).pipe(
        Effect.mapError((cause) => {
          return OperationError.make({ cause, message: 'Studio data could not be saved' });
        }),
      );

      return yield* io(async () => {
        return await this.#bucket.put(this.key(path), text, { httpMetadata: { contentType: 'application/json' }, onlyIf });
      });
    });
  }

  /**
   * Deletes the object at a full bucket key.
   */
  #deleteObject(key: string) {
    return io(async () => {
      await this.#bucket.delete(key);
    });
  }

  /**
   * Reads the object at a full bucket key, or null when it does not exist.
   */
  #getObject(key: string, options?: ObjectReadOptions) {
    return io(async () => {
      return await this.#bucket.get(key, options);
    });
  }

  /**
   * Lists one page of keys under a full bucket key prefix.
   */
  #listPage(options: ObjectListOptions) {
    return io(async () => {
      return await this.#bucket.list(options);
    });
  }

  /**
   * Reads and decodes the JSON record at a full bucket key, or null when it does not exist.
   */
  #readObject<Value>(key: string, schema: Schema.Codec<Value, unknown>) {
    return Effect.gen({ self: this }, function* () {
      const object = yield* this.#getObject(key);

      if (object === null) {
        return null;
      }

      return yield* this.decode(object, schema);
    });
  }

  /**
   * Deletes the listed page of keys, then continues with the next page until the listing is complete.
   * R2 lists at most a page per call, so large prefixes are removed in several rounds.
   */
  #removePages(prefix: string, cursor: Option.Option<string>): Operation<void> {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.#listPage(removalPageOptions(prefix, cursor));
      yield* Effect.forEach(
        page.objects,
        (object) => {
          return this.#deleteObject(object.key);
        },
        { concurrency: STORAGE_CONCURRENCY, discard: true },
      );

      if (!page.truncated || page.cursor === '') {
        return;
      }

      yield* this.#removePages(prefix, Option.some(page.cursor));
    });
  }
}
