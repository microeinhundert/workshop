import { StorageConflictError } from './errors.js';

export function requireGenerationWrite(written) {
  if (!written)
    throw new StorageConflictError(
      'Generation changed concurrently; retry the same operation',
    );
}
