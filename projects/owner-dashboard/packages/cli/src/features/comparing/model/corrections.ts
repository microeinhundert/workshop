import { Array } from 'effect';

import type { Correction } from '#src/features/comparing/model/correction.ts';
import type { GithubState } from '#src/features/comparing/model/github-record.ts';
import { mergeCorrections, mergeNumbers } from '#src/features/comparing/model/merge-corrections.ts';
import type { SavedDashboard } from '#src/features/comparing/model/saved-documents.ts';
import { taskCorrections, taskNumbers } from '#src/features/comparing/model/task-corrections.ts';
import { ticketCorrections, ticketNumbers } from '#src/features/comparing/model/ticket-corrections.ts';

/**
 * Every number that the Dashboard names, each once.
 */
export const namedNumbers = ({ merges, streams, tasks }: SavedDashboard): readonly number[] => {
  return Array.dedupe([...mergeNumbers(merges), ...ticketNumbers(streams), ...taskNumbers(tasks)]);
};

/**
 * What the Dashboard says otherwise than GitHub. The documents have to be older than what GitHub says: a correction
 * whose version still holds then only ever brings the newer truth, whoever else writes beside it.
 */
export const correctionsOf = (saved: SavedDashboard, github: GithubState): readonly Correction[] => {
  return [...mergeCorrections(saved, github), ...ticketCorrections(saved.streams, github), ...taskCorrections(saved.tasks, github)];
};
