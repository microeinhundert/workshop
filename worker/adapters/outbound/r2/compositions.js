import { Composition } from '../../../domain/composition.js';
import { identifier } from '../../../domain/identity.js';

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
