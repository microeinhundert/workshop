import { DocumentIdSchema, MergeFieldsSchema, SessionFieldsSchema, TaskFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Record, Schema, Struct } from 'effect';

import type { Dashboard } from '#src/app/dashboard.ts';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * Stored documents by their ID.
 */
type Stored = {
  readonly [Id in string]: Schema.JsonObject;
};

/**
 * A collection as the page reads it.
 */
const loaded = <Fields extends object, Encoded>(schema: Schema.Codec<Fields, Encoded>, stored: Stored) => {
  return Collection.Loaded({
    documents: Array.map(Record.toEntries(stored), ([id, fields]) => {
      return Struct.assign(Option.getOrThrow(Schema.decodeUnknownOption(schema)(fields)), {
        id: DocumentIdSchema.make(id),
      });
    }),
  });
};

/**
 * A dashboard that has all of its collections, with these in them.
 */
export const dashboardOf = ({ merges, tasks }: { readonly merges: Stored; readonly tasks: Stored }): Dashboard => {
  const none = Collection.Loaded({
    documents: [],
  });

  return {
    decisions: none,
    log: none,
    merges: loaded(MergeFieldsSchema, merges),
    sessions: loaded(SessionFieldsSchema, {
      one: {
        state: 'working',
      },
    }),
    status: none,
    streams: none,
    tasks: loaded(TaskFieldsSchema, tasks),
  };
};
