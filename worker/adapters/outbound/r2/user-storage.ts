import type {
  R2Bucket,
  R2ObjectBody,
  R2GetOptions,
  R2PutOptions,
} from '@cloudflare/workers-types';
import { Effect, Schema } from 'effect';
import { io } from '../../../application/effects.ts';
import { OperationError } from '../../../application/errors.ts';
import type { ImageBytes } from '../../../domain/types.ts';

export class UserStorage {
  readonly #bucket: R2Bucket;
  readonly #root: string;
  constructor(bucket: R2Bucket, userId: string) {
    this.#bucket = bucket;
    this.#root = `users/${userId}/`;
  }
  key(path: string) {
    return this.#root + path;
  }
  blob(path: string, options?: Omit<R2GetOptions, 'onlyIf'>) {
    return io(() => this.#bucket.get(this.key(path), options));
  }
  metadata(path: string) {
    return io(() => this.#bucket.head(this.key(path)));
  }
  putBlob(path: string, image: ImageBytes) {
    return io(() =>
      this.#bucket.put(this.key(path), image.data, {
        httpMetadata: { contentType: image.mime },
      }),
    ).pipe(Effect.asVoid);
  }
  remove(path: string) {
    return io(() => this.#bucket.delete(this.key(path)));
  }
  decode<A>(object: R2ObjectBody, schema: Schema.Decoder<A>) {
    return io(() => object.json<unknown>()).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(schema)),
      Effect.mapError(
        (cause) => new OperationError('Saved Studio data is invalid', { cause }),
      ),
    );
  }
  read<A>(path: string, schema: Schema.Decoder<A>) {
    return this.blob(path).pipe(
      Effect.flatMap((object) =>
        object ? this.decode(object, schema) : Effect.succeed(null),
      ),
    );
  }
  write(path: string, value: unknown, options?: R2PutOptions) {
    return io(() =>
      this.#bucket.put(this.key(path), JSON.stringify(value), {
        httpMetadata: { contentType: 'application/json' },
        ...options,
      }),
    );
  }
  removePrefix(path: string) {
    const self = this;
    return Effect.gen(function* () {
      let cursor: string | undefined;
      do {
        const page = yield* io(() =>
          self.#bucket.list({
            prefix: self.key(path),
            limit: 100,
            ...(cursor ? { cursor } : {}),
          }),
        );
        yield* Effect.forEach(
          page.objects,
          (object) => io(() => self.#bucket.delete(object.key)),
          { concurrency: 6, discard: true },
        );
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    });
  }
  list<A>(
    path: string,
    schema: Schema.Decoder<A>,
    options: { limit?: number; cursor?: string } = {},
  ) {
    const self = this;
    return Effect.gen(function* () {
      const page = yield* io(() =>
        self.#bucket.list({ ...options, prefix: self.key(path) }),
      );
      const items = yield* Effect.forEach(
        page.objects,
        (entry) =>
          io(() => self.#bucket.get(entry.key)).pipe(
            Effect.flatMap((object) =>
              object ? self.decode(object, schema) : Effect.succeed(null),
            ),
          ),
        { concurrency: 6 },
      );
      return {
        items: items.filter((item): item is A => item !== null),
        cursor: page.truncated ? page.cursor : null,
      };
    });
  }
}
