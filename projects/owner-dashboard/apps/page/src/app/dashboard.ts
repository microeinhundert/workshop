import { Array, Record } from 'effect';

import type { Decision } from '#src/features/decisions/model/decision.ts';
import type { LogEntry } from '#src/features/log/model/log-entry.ts';
import type { Merge } from '#src/features/merges/model/merge.ts';
import type { Task } from '#src/features/tasks/model/task.ts';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * Everything the page shows, by the collection it is stored in.
 */
export interface Dashboard {
  readonly decisions: Collection<Decision>;
  readonly log: Collection<LogEntry>;
  readonly merges: Collection<Merge>;
  readonly tasks: Collection<Task>;
}

/**
 * The dashboard before any document has arrived.
 */
export const LOADING_DASHBOARD: Dashboard = {
  decisions: Collection.Loading(),
  log: Collection.Loading(),
  merges: Collection.Loading(),
  tasks: Collection.Loading(),
};

/**
 * Whether the page still waits for any of its collections.
 */
export const isLoading = (dashboard: Dashboard): boolean => {
  return Array.some(
    Record.values<string, Collection<unknown>>({
      ...dashboard,
    }),
    Collection.$is('Loading'),
  );
};
