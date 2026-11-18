import type { R2Bucket, R2GetOptions, R2ObjectBody, R2PutOptions } from '@cloudflare/workers-types';
import { Array, Effect, Schema } from 'effect';

import { io } from '@/shared/lib/effects';
import { OperationError } from '@/shared/model/errors';
import type { Operation } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/types';

const REMOVE_PAGE_SIZE = 100;

const STORAGE_CONCURRENCY = 6;

interface ListOptions {
  cursor?: string;
  limit?: number;
}

/** One user's slice of the R2 bucket, addressed by paths relative to that user's root. */
export class UserStorage {
  readonly #bucket: R2Bucket;
  readonly #root: string;

  constructor(bucket: R2Bucket, userId: string) {
    this.#bucket = bucket;
    this.#root = `users/${userId}/`;
  }

  blob(path: string, options?: Omit<R2GetOptions, 'onlyIf'>) {
    return this.#getObject(this.key(path), options);
  }

  decode<Value>(object: R2ObjectBody, schema: Schema.Decoder<Value>) {
    return Effect.gen(function* () {
      const json = yield* io(async () => {
        return await object.json<unknown>();
      });
      return yield* Schema.decodeUnknownEffect(schema)(json);
    }).pipe(
      Effect.mapError((cause) => {
        return new OperationError('Saved Studio data is invalid', { cause });
      }),
    );
  }

  key(path: string) {
    return this.#root + path;
  }

  list<Value>(path: string, schema: Schema.Decoder<Value>, options: ListOptions = {}) {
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
        items: Array.filter(items, (item): item is Value => {
          return item !== null;
        }),
      };
    });
  }

  metadata(path: string) {
    return io(async () => {
      return await this.#bucket.head(this.key(path));
    });
  }

  putBlob(path: string, image: ImageBytes) {
    return io(async () => {
      return await this.#bucket.put(this.key(path), image.data, { httpMetadata: { contentType: image.mime } });
    }).pipe(Effect.asVoid);
  }

  read<Value>(path: string, schema: Schema.Decoder<Value>) {
    return this.#readObject(this.key(path), schema);
  }

  remove(path: string) {
    return this.#deleteObject(this.key(path));
  }

  removePrefix(path: string) {
    return this.#removePages(this.key(path), undefined);
  }

  write(path: string, value: unknown, options?: R2PutOptions) {
    return io(async () => {
      return await this.#bucket.put(this.key(path), JSON.stringify(value), { httpMetadata: { contentType: 'application/json' }, ...options });
    });
  }

  #deleteObject(key: string) {
    return io(async () => {
      await this.#bucket.delete(key);
    });
  }

  #getObject(key: string, options?: Omit<R2GetOptions, 'onlyIf'>) {
    return io(async () => {
      return await this.#bucket.get(key, options);
    });
  }

  #listPage(options: ListOptions & { prefix: string }) {
    return io(async () => {
      return await this.#bucket.list(options);
    });
  }

  #readObject<Value>(key: string, schema: Schema.Decoder<Value>) {
    return Effect.gen({ self: this }, function* () {
      const object = yield* this.#getObject(key);
      if (object === null) {
        return null;
      }
      return yield* this.decode(object, schema);
    });
  }

  #removePages(prefix: string, cursor: string | undefined): Operation<void> {
    return Effect.gen({ self: this }, function* () {
      const page = yield* this.#listPage({ limit: REMOVE_PAGE_SIZE, prefix, ...(cursor === undefined ? {} : { cursor }) });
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
      yield* this.#removePages(prefix, page.cursor);
    });
  }
}
