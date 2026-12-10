import { Effect, Option } from 'effect';

import type { SnapshotCursorError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotPage } from '#src/shared/model/snapshot-page.ts';
import { idsOf } from '#tests/helpers/snapshot-providers.ts';

/**
 * A search of one page after a cursor, if it is given one.
 */
type PageSearch = (cursor: Option.Option<string>) => Effect.Effect<SnapshotPage, SnapshotCursorError | SnapshotProviderError>;

/**
 * Where a walk through the pages of a search stands: the cursor it was left with, the ids it was shown and the pages it
 * took.
 */
export interface Walked {
  readonly cursor: Option.Option<string>;
  readonly ids: readonly string[];
  readonly steps: number;
}

/**
 * Walks the pages of a search from where it stands to its end, at most ten pages, and answers where it ended.
 */
export const walk = (search: PageSearch, from: Walked): Effect.Effect<Walked, SnapshotCursorError | SnapshotProviderError> => {
  return Effect.flatMap(search(from.cursor), (page) => {
    const walked = {
      cursor: Option.fromNullishOr(page.nextCursor),
      ids: [...from.ids, ...idsOf(page.snapshots)],
      steps: from.steps + 1,
    };

    if (Option.isNone(walked.cursor) || walked.steps >= 10) {
      return Effect.succeed(walked);
    }

    return walk(search, walked);
  });
};

/**
 * A walk that has not begun.
 */
export const START: Walked = {
  cursor: Option.none(),
  ids: [],
  steps: 0,
};
