import { Effect, Result } from 'effect';

import { asset } from '@/shared/api/r2-asset';
import type { UserStorage } from '@/shared/api/r2-user-storage';
import { domain } from '@/shared/lib/effects';
import { requireIdentifier } from '@/shared/model/identity';
import type { ImageStore } from '@/shared/model/ports';
import type { ImageBytes } from '@/shared/model/types';
export class R2Images implements ImageStore {
  readonly storage: UserStorage;
  constructor(storage: UserStorage) {
    this.storage = storage;
  }
  get(id: string) {
    return domain(() => requireIdentifier(id).pipe(Result.map((id) => `images/${id}`))).pipe(
      Effect.flatMap((path) => this.storage.blob(path)),
      Effect.flatMap(asset),
    );
  }
  put(id: string, image: ImageBytes) {
    return domain(() => requireIdentifier(id).pipe(Result.map((id) => `images/${id}`))).pipe(Effect.flatMap((path) => this.storage.putBlob(path, image)));
  }
}
