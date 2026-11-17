import { BulkGeneration } from '../../../domain/bulk-generation.js';
import { Generation } from '../../../domain/generation.js';
import { identifier } from '../../../domain/identity.js';
import { requireGenerationWrite } from '../storage-guards.js';

export class R2Generations {
  constructor(storage) {
    this.storage = storage;
  }
  path(ref) {
    return `jobs/${ref.draftId}/${ref.requestId}`;
  }
  async get(ref) {
    const record = await this.storage.read(this.path(ref));
    return record
      ? record.kind === 'bulk'
        ? new BulkGeneration(record)
        : new Generation(record)
      : null;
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
        .filter((record) => record.status !== 'Deleted' && !record.batch_id)
        .map((record) =>
          record.kind === 'bulk' ? new BulkGeneration(record) : new Generation(record),
        ),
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
