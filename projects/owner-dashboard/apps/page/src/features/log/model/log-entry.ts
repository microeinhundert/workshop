import type { LogFieldsSchema } from '@microeinhundert/owner-dashboard-documents';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * Something that happened.
 */
export type LogEntry = ReadDocument<typeof LogFieldsSchema.Type>;
