import { identifier } from '../../../domain/identity.js';
import { asset } from './asset.js';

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
