import { Array, Console, Effect } from 'effect';

import type { AddLinkSchema } from '#src/features/tracker/model/tracker-board-operations.ts';
import { trackerCallFailed } from '#src/features/tracker/model/tracker-command-failures.ts';
import type { TRANSITION_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * `tracker link FROM TO TYPE`: links two issues, the issue `from` standing in the relation `type` to the issue `to`,
 * and prints the link with its direction.
 */
export const linkIssues = Effect.fn('linkIssues')(function* (link: typeof AddLinkSchema.Type) {
  const tracker = yield* Tracker;

  yield* Effect.mapError(tracker.link(link), (failure) => {
    return trackerCallFailed(failure, 'Nothing was linked: check both keys and the link type.');
  });

  yield* Console.log(`linked: ${link.from} ${link.type} ${link.to}`);
});

/**
 * `tracker rank ANCHOR KEY…`: puts the issues, in their order, right after the anchor, and prints the order; the
 * tracker's adapter sends them in the batches it takes.
 */
export const rankIssues = Effect.fn('rankIssues')(function* (anchor: string, keys: readonly [string, ...string[]]) {
  const tracker = yield* Tracker;

  yield* Effect.mapError(
    tracker.rank({
      after: anchor,
      keys,
    }),
    (failure) => {
      return trackerCallFailed(failure, 'Show the board before ranking again: issues before the one that failed may have moved.');
    },
  );

  yield* Console.log(`ranked after ${anchor}: ${Array.join(keys, ' ')}`);
});

/**
 * `tracker transition KEY STATUS`: moves an issue to the status of the given name, as the tracker's adapter reads
 * status words, and prints the status the issue then has, by the tracker's own name for it.
 */
export const transitionIssue = Effect.fn('transitionIssue')(function* (move: (typeof TRANSITION_OPERATION.request.Type)['input']) {
  const tracker = yield* Tracker;

  const moved = yield* Effect.mapError(tracker.transition(move), (failure) => {
    return trackerCallFailed(failure, 'Nothing was moved: check the key, and the status as the tracker names it.');
  });

  yield* Console.log(`moved: ${move.key} to "${shownName(moved.status.name)}" (${moved.status.category})`);
});
