import { Array, Record } from 'effect';

import { type R2DeletionRun, totalRecords } from '#src/app/r2-copy/model/r2-record-deletion.ts';

/**
 * How many of a run's keys the report lists as a sample.
 */
export const KEY_SAMPLE_SIZE = 10;

/**
 * The lines `studio-db delete-r2-records` prints for a run, prefixed by what the run did (`matched` for a dry run,
 * `deleted` for a delete): the records per kind, their total, and a sample of the first keys.
 */
export const deletionReportLines = (run: R2DeletionRun, verb: string): readonly string[] => {
  const counts = Array.map(Record.toEntries(run.counts), ([kind, count]) => {
    return `${verb} ${kind}: ${count}`;
  });

  const sample = Array.map(Array.take(run.keys, KEY_SAMPLE_SIZE), (key) => {
    return `sample ${key}`;
  });

  return [...counts, `${verb} total: ${totalRecords(run.counts)}`, ...sample];
};
