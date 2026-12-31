import { Array, Record } from 'effect';

import type { Decision } from '#src/features/decisions/model/decision.ts';
import type { LogEntry } from '#src/features/log/model/log-entry.ts';
import type { Session } from '#src/features/map/model/session.ts';
import type { WorkStream } from '#src/features/map/model/work-stream.ts';
import type { Merge } from '#src/features/merges/model/merge.ts';
import type { Status } from '#src/features/overview/model/status.ts';
import type { Task } from '#src/features/tasks/model/task.ts';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * Everything the page shows, by the collection it is stored in.
 */
export interface Dashboard {
  readonly decisions: Collection<Decision>;
  readonly log: Collection<LogEntry>;
  readonly merges: Collection<Merge>;
  readonly sessions: Collection<Session>;
  readonly status: Collection<Status>;
  readonly streams: Collection<WorkStream>;
  readonly tasks: Collection<Task>;
}

/**
 * The dashboard before any document has arrived.
 */
export const LOADING_DASHBOARD: Dashboard = {
  decisions: Collection.Loading(),
  log: Collection.Loading(),
  merges: Collection.Loading(),
  sessions: Collection.Loading(),
  status: Collection.Loading(),
  streams: Collection.Loading(),
  tasks: Collection.Loading(),
};

/**
 * The collections, whatever they hold.
 */
const collectionsOf = (dashboard: Dashboard) => {
  return Record.values<string, Collection<unknown>>({
    ...dashboard,
  });
};

/**
 * Whether the page still waits for any of its collections.
 */
export const isLoading = (dashboard: Dashboard): boolean => {
  return Array.some(collectionsOf(dashboard), Collection.$is('Loading'));
};

/**
 * Whether the page lost any of its collections.
 */
export const hasLost = (dashboard: Dashboard): boolean => {
  return Array.some(collectionsOf(dashboard), Collection.$is('Failed'));
};

/**
 * Whether the page got none of its collections.
 */
export const isLost = (dashboard: Dashboard): boolean => {
  return Array.every(collectionsOf(dashboard), Collection.$is('Failed'));
};
