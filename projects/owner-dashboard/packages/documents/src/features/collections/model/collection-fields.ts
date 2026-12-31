import { LookupTable } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

import { DecisionFieldsSchema } from '#src/features/collections/model/decision-fields.ts';
import { LogFieldsSchema } from '#src/features/collections/model/log-fields.ts';
import { MergeFieldsSchema } from '#src/features/collections/model/merge-fields.ts';
import { SessionFieldsSchema } from '#src/features/collections/model/session-fields.ts';
import { StatusFieldsSchema } from '#src/features/collections/model/status-fields.ts';
import { StreamFieldsSchema } from '#src/features/collections/model/stream-fields.ts';
import { TaskFieldsSchema } from '#src/features/collections/model/task-fields.ts';

/**
 * How the fields of a document are stored, by the name of its collection.
 */
export const COLLECTION_FIELDS = LookupTable.make({
  decisions: DecisionFieldsSchema,
  log: LogFieldsSchema,
  merges: MergeFieldsSchema,
  sessions: SessionFieldsSchema,
  status: StatusFieldsSchema,
  streams: StreamFieldsSchema,
  tasks: TaskFieldsSchema,
});

/**
 * The name of a collection.
 */
export const CollectionNameSchema = Schema.Literals(['decisions', 'log', 'merges', 'sessions', 'status', 'streams', 'tasks']);

/**
 * The name of a collection.
 */
export type CollectionName = typeof CollectionNameSchema.Type;
