import { Effect } from 'effect';

import { githubState } from '#src/features/comparing/api/github-state.ts';
import { savedList } from '#src/features/comparing/api/saved-list.ts';
import { correctionsOf, namedNumbers } from '#src/features/comparing/model/corrections.ts';
import type { SavedDashboard } from '#src/features/comparing/model/saved-documents.ts';

/**
 * Where the tool `db_list` saved each collection.
 */
type SavedFiles = {
  readonly [Collection in keyof SavedDashboard]: string;
};

/**
 * Holds what the Dashboard said against what GitHub says now, which it asks only once the documents are read.
 */
export const comparison = Effect.fn('comparison')(function* (files: SavedFiles) {
  const saved = yield* Effect.all(
    {
      log: savedList(files.log),
      merges: savedList(files.merges),
      streams: savedList(files.streams),
      tasks: savedList(files.tasks),
    },
    {
      concurrency: 'unbounded',
    },
  );

  const github = yield* githubState(namedNumbers(saved));

  return correctionsOf(saved, github);
});
