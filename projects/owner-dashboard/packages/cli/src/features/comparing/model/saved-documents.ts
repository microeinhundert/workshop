import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Schema } from 'effect';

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
