import type { DecisionFieldsSchema } from '@microeinhundert/owner-dashboard-documents';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * What was decided for the owner while they were away.
 */
export type Decision = ReadDocument<typeof DecisionFieldsSchema.Type>;
