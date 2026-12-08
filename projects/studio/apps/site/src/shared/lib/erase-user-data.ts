import { DateTime, Effect } from 'effect';

import { domain } from '#src/shared/lib/domain-effect.ts';
import { ERASURE_GRACE, requireErasable } from '#src/shared/model/erasure-rule.ts';
import { ErasureSchema } from '#src/shared/model/erasure-view.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';

/**
 * Erases everything the signed-in user has stored: every draft, generation and group, upload, result and preview,
 * favorite, snapshot choice and collection, and the saved key. The records go first, in one atomic batch that deletes
 * nothing while the user has work that started within the grace period (`UserErasure.eraseRecords`), so a submission
 * that could still be paid for and recorded keeps its data, and one that comes after the batch finds no draft to claim.
 * Whether it went through is judged on the rows afterwards (`hasRecords`: any record left refuses), never on the recent work as it is by then, which may have been deleted meanwhile; the files follow only once it passed. Each step
 * succeeds when repeated, so an erasure that stopped halfway is finished by running it again. Files of work the user
 * starts while the erasure runs may be removed with the rest.
 */
export const eraseUserData = Effect.fn('Erasure.eraseUserData')(function* () {
  const erasure = yield* Erasure;
  const now = yield* DateTime.now;
  const since = DateTime.subtractDuration(now, ERASURE_GRACE);

  yield* erasure.eraseRecords(since);
  const hasRecords = yield* erasure.hasRecords;

  yield* domain(() => {
    return requireErasable(!hasRecords);
  });
  yield* erasure.eraseFiles;

  return ErasureSchema.make({
    erased: true,
  });
});
