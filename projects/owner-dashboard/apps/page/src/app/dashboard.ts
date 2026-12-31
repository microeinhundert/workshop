import type { LogEntry } from '#src/features/log/model/log-entry.ts';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * Everything the page shows, by the collection it is stored in.
 */
export interface Dashboard {
  readonly log: Collection<LogEntry>;
}

/**
 * The dashboard before any document has arrived.
 */
export const LOADING_DASHBOARD: Dashboard = {
  log: Collection.Loading(),
};
