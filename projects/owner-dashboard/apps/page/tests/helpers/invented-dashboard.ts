import type { CollectionName } from '@microeinhundert/owner-dashboard-documents';
import { Array, Record, type Schema } from 'effect';

import type { Dashboard } from '#src/app/dashboard.ts';
import { Collection } from '#src/shared/model/collection.ts';
import { documentsIn } from '#tests/helpers/read-document.ts';

/**
 * Stored documents by their ID.
 */
type Stored = {
  readonly [Id in string]: Schema.JsonObject;
};

/**
 * A collection as the page reads it.
 */
const loaded = <Name extends CollectionName>(collection: Name, stored: Stored) => {
  const readDocument = documentsIn(collection);

  return Collection.Loaded({
    documents: Array.map(Record.toEntries(stored), ([id, fields]) => {
      return readDocument(id, fields);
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
    merges: loaded('merges', merges),
    sessions: loaded('sessions', {
      one: {
        state: 'working',
      },
    }),
    status: none,
    streams: none,
    tasks: loaded('tasks', tasks),
  };
};
