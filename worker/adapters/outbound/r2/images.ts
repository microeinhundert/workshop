import { Effect, Result } from 'effect';
import { identifier } from '../../../domain/identity.ts';
import { domain } from '../../../application/effects.ts';
import type { ImageBytes } from '../../../domain/types.ts';
import type { ImageStore } from '../../../application/ports.ts';
import type { UserStorage } from './user-storage.ts';
import { asset } from './asset.ts';
export class R2Images implements ImageStore {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  get(id: string) {
    return domain(() => identifier(id).pipe(Result.map((id) => `images/${id}`))).pipe(
      Effect.flatMap((path) => this.storage.blob(path)),
      Effect.flatMap(asset),
    );
  }
  put(id: string, image: ImageBytes) {
    return domain(() => identifier(id).pipe(Result.map((id) => `images/${id}`))).pipe(
      Effect.flatMap((path) => this.storage.putBlob(path, image)),
    );
  }
}
