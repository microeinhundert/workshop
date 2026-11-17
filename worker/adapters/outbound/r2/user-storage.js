import { identifier } from '../../../domain/identity.js';

export class UserStorage {
  #bucket;
  #root;
  constructor(bucket, userId) {
    this.#bucket = bucket;
    this.#root = `users/${identifier(userId)}/`;
  }
  key(path) {
    return this.#root + path;
  }
  async blob(path, options) {
    return this.#bucket.get(this.key(path), options);
  }
  async metadata(path) {
    return this.#bucket.head(this.key(path));
  }
  async putBlob(path, image) {
    await this.#bucket.put(this.key(path), image.data, {
      httpMetadata: { contentType: image.mime },
    });
  }
  async remove(path) {
    await this.#bucket.delete(this.key(path));
  }
  async read(path) {
    const object = await this.#bucket.get(this.key(path));
    return object ? object.json() : null;
  }
  async write(path, value, options) {
    return this.#bucket.put(this.key(path), JSON.stringify(value), {
      httpMetadata: { contentType: 'application/json' },
      ...options,
    });
  }
  async removePrefix(path) {
    let cursor;
    do {
      const page = await this.#bucket.list({
        prefix: this.key(path),
        limit: 100,
        ...(cursor ? { cursor } : {}),
      });
      await Promise.all(page.objects.map((object) => this.#bucket.delete(object.key)));
      cursor = page.truncated ? page.cursor : null;
    } while (cursor);
  }
  async list(path, options) {
    const page = await this.#bucket.list({ prefix: this.key(path), ...options });
    return {
      items: (
        await Promise.all(
          page.objects.map(async (object) =>
            (await this.#bucket.get(object.key))?.json(),
          ),
        )
      ).filter(Boolean),
      cursor: page.truncated ? page.cursor : null,
    };
  }
}
