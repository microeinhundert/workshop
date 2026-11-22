import { Array, Record } from 'effect';

import type { R2CopyProgress } from '#src/app/r2-copy/model/r2-copy-progress.ts';

/**
 * The lines `studio-db copy-r2` prints for a finished copy: the records copied per type, then every record it could
 * not convert or converted only in part, with its bucket key and the reason.
 */
export const copyReportLines = (progress: R2CopyProgress): readonly string[] => {
  const counts = Array.map(Record.toEntries(progress.copied), ([type, count]) => {
    return `copied ${type}: ${count}`;
  });

  const unconvertible = Array.map(progress.unconvertible, ({ key, reason }) => {
    return `unconvertible ${key}: ${reason}`;
  });

  return [...counts, `unconvertible records: ${progress.unconvertible.length}`, ...unconvertible];
};
