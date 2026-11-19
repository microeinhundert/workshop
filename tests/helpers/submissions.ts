import { Array, Effect } from 'effect';

import type { Studio } from './studio.ts';

/**
 * The parsed body of the first or the most recent paid BFL submission; the fixture dies loudly when nothing was
 * submitted.
 */
export const submission = Effect.fn('submission')(function* (fixture: Studio, position: 'first' | 'last') {
  const submissions = yield* fixture.submissions;
  const selected = position === 'first' ? Array.head(submissions) : Array.last(submissions);

  return yield* Effect.orDie(Effect.fromOption(selected));
});
