import { Array, Effect, Option, Stream, String, Tuple } from 'effect';

import type { ObjectBucket, ObjectListing, ObjectListOptions, ObjectReadOptions } from '#src/shared/api/object-bucket.ts';
import { io } from '#src/shared/lib/studio-io.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';

/**
 * Keys listed per page while removing a prefix, and deleted per batched R2 call (R2 accepts up to 1000).
 */
const REMOVE_PAGE_SIZE = 100;

/**
 * The cursor the next page starts after, or none when the page completed the listing.
 */
const nextCursor = (page: ObjectListing): Option.Option<string> => {
  if (!page.truncated || String.isEmpty(page.cursor)) {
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
 * Lists one page of keys under a full bucket key prefix.
 */
const listPage = (bucket: ObjectBucket, options: ObjectListOptions) => {
  return io(() => {
    return bucket.list(options);
  });
};

/**
 * Deletes the objects at one or more full bucket keys in a single R2 call. A call a caller gives up on (a timeout
 * interrupts it) may still complete in R2, and deleting a key that is not there succeeds, so a removal is idempotent
 * and a caller repeats it after a timeout.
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
      return Tuple.make(listedKeys(page), nextPageOptions(options, page));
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
  constructor(bucket: ObjectBucket, userId: UserId) {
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
   * The full bucket key of a user-relative path.
   */
  key(path: string) {
    return this.#root + path;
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
}
