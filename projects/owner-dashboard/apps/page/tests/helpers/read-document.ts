import { COLLECTION_FIELDS, type CollectionName, DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option, Schema } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * Reads documents of a collection as the page does.
 */
export const documentsIn = <Name extends CollectionName>(collection: Name) => {
  const readFields = Schema.decodeUnknownOption(COLLECTION_FIELDS.get(collection));

  return (id: string, stored: Schema.JsonObject): ReadDocument<(typeof COLLECTION_FIELDS.entries)[Name]['Type']> => {
    return {
      ...Option.getOrThrow(readFields(stored)),
      id: DocumentIdSchema.make(id),
    };
  };
};
