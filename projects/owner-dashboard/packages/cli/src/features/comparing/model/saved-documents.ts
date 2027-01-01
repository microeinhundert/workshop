import { type CollectionName, DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Schema } from 'effect';

import { documentPath } from '#src/shared/model/document-path.ts';

/**
 * A line of the file that the tool `db_list` saves: a document as it is stored, with its version.
 */
export const SavedDocumentSchema = Schema.Struct({
  data: Schema.JsonObject,
  id: DocumentIdSchema,
  version: Schema.Int,
});

/**
 * A document as it was when the list was saved.
 */
export type SavedDocument = typeof SavedDocumentSchema.Type;

/**
 * What the Dashboard said before GitHub was asked.
 */
export interface SavedDashboard {
  readonly log: readonly SavedDocument[];
  readonly merges: readonly SavedDocument[];
  readonly streams: readonly SavedDocument[];
  readonly tasks: readonly SavedDocument[];
}

/**
 * What a write of a saved document names, so that the database refuses it where somebody else was faster.
 */
export const targetOf = (collection: CollectionName, { id, version }: SavedDocument) => {
  return {
    ifVersion: version,
    path: documentPath(collection, id),
  };
};
