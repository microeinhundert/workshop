import { requireGenerationWrite } from './storage-guards.js';
import { Composition } from '../../domain/composition.js';
import { Generation } from '../../domain/generation.js';
import { identifier } from '../../domain/identity.js';

class UserStorage {
  constructor(bucket, userId) {
    this.bucket = bucket;
    this.root = `users/${identifier(userId)}/`;
  }
  key(path) {
    return this.root + path;
  }
  async blob(path, options) {
    return this.bucket.get(this.key(path), options);
  }
  async metadata(path) {
    return this.bucket.head(this.key(path));
  }
  async putBlob(path, image) {
    await this.bucket.put(this.key(path), image.data, {
      httpMetadata: { contentType: image.mime },
    });
  }
  async remove(path) {
    await this.bucket.delete(this.key(path));
  }
  async read(path) {
    const object = await this.bucket.get(this.key(path));
    return object ? object.json() : null;
  }
  async write(path, value, options) {
    return this.bucket.put(this.key(path), JSON.stringify(value), {
      httpMetadata: { contentType: 'application/json' },
      ...options,
    });
  }
  async list(path, options) {
    const page = await this.bucket.list({ prefix: this.key(path), ...options });
    return {
      items: (
        await Promise.all(
          page.objects.map(async (object) =>
            (await this.bucket.get(object.key))?.json(),
          ),
        )
      ).filter(Boolean),
      cursor: page.truncated ? page.cursor : null,
    };
  }
}

function asset(object) {
  return object
    ? {
        mime: object.httpMetadata.contentType,
        etag: object.etag,
        size: object.size,
        body: object.body,
        readBytes: async () => new Uint8Array(await object.arrayBuffer()),
      }
    : null;
}

export class R2Compositions {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    const record = await this.storage.read(`drafts/${identifier(id)}`);
    return record ? new Composition(record) : null;
  }
  async save(composition) {
    await this.storage.write(`drafts/${composition.id}`, composition.toJSON());
  }
  async list() {
    return (await this.storage.list('drafts/', { limit: 30 })).items.map(
      (record) => new Composition(record),
    );
  }
}

export class R2Generations {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  async get(ref) {
    const record = await this.storage.read(this.path(ref));
    return record ? new Generation(record) : null;
  }
  async save(generation) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const object = await this.storage.blob(this.path(generation.ref));
      const current = object ? await object.json() : null;
      if (current?.status === 'Deleted' && !generation.deleted) return false;
      const written = await this.storage.write(
        this.path(generation.ref),
        generation.toJSON(),
        {
          onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' },
        },
      );
      if (written) return true;
    }
    requireGenerationWrite(false);
  }
  async claim(generation) {
    return !!(await this.storage.write(this.path(generation.ref), generation.toJSON(), {
      onlyIf: { etagDoesNotMatch: '*' },
    }));
  }
  async page(prefix, cursor) {
    const page = await this.storage.list(prefix, {
      limit: 50,
      ...(cursor ? { cursor } : {}),
    });
    return {
      items: page.items
        .filter((record) => record.status !== 'Deleted')
        .map((record) => new Generation(record)),
      cursor: page.cursor,
    };
  }
  async list(draftId, cursor) {
    return this.page(`jobs/${identifier(draftId)}/`, cursor);
  }
  async listAll(cursor) {
    return this.page('jobs/', cursor);
  }
}

export class R2Images {
  constructor(storage) {
    this.storage = storage;
  }
  async get(id) {
    return asset(await this.storage.blob(`images/${identifier(id)}`));
  }
  async put(id, image) {
    await this.storage.putBlob(`images/${identifier(id)}`, image);
  }
}

export class R2Results {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `results/${ref.draftId}/${ref.requestId}`;
  }
  async lookup(method, ref, options) {
    return (
      (await this.storage[method](this.path(ref), options)) ||
      (await this.storage[method](`results/${ref.requestId}`, options))
    );
  }
  async get(ref, range) {
    return asset(await this.lookup('blob', ref, range ? { range } : undefined));
  }
  async head(ref) {
    const object = await this.lookup('metadata', ref);
    return object ? { mime: object.httpMetadata.contentType, size: object.size } : null;
  }
  async put(ref, image) {
    await this.storage.putBlob(this.path(ref), image);
  }
  previewPrefix(ref) {
    return `previews/${ref.draftId}/${ref.requestId}/`;
  }
  async getPreview(ref, key) {
    return asset(await this.storage.blob(this.previewPrefix(ref) + key));
  }
  async putPreview(ref, key, image) {
    await this.storage.putBlob(this.previewPrefix(ref) + key, image);
  }
  async previewInfo(ref, version) {
    return this.storage.read(this.previewPrefix(ref) + version + '/info');
  }
  async savePreviewInfo(ref, version, value) {
    await this.storage.write(this.previewPrefix(ref) + version + '/info', value);
  }
  async removePreviews(ref) {
    let cursor;
    do {
      const page = await this.storage.bucket.list({
        prefix: this.storage.key(this.previewPrefix(ref)),
        limit: 100,
        ...(cursor ? { cursor } : {}),
      });
      await Promise.all(
        page.objects.map((object) => this.storage.bucket.delete(object.key)),
      );
      cursor = page.truncated ? page.cursor : null;
    } while (cursor);
  }
  async remove(ref) {
    await this.removePreviews(ref);
    await this.storage.remove(this.path(ref));
    if (!(await this.storage.metadata(`results/${ref.requestId}`))) return;
    // Legacy results shared a request-only key. Preserve it if another live job references it.
    let cursor;
    do {
      const page = await this.storage.list('jobs/', {
        limit: 100,
        ...(cursor ? { cursor } : {}),
      });
      if (
        page.items.some(
          (job) =>
            job.status !== 'Deleted' &&
            job.id === ref.requestId &&
            job.draft_id !== ref.draftId,
        )
      )
        return;
      cursor = page.cursor;
    } while (cursor);
    await this.storage.remove(`results/${ref.requestId}`);
  }
}

export function storageAdapters(bucket, userId) {
  const storage = new UserStorage(bucket, userId);
  return {
    storage,
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage),
  };
}
