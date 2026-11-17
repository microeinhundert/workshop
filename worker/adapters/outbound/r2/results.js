import { asset } from './asset.js';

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
    await this.storage.removePrefix(this.previewPrefix(ref));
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
