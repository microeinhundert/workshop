import { DateTime, Effect } from 'effect';

import { domain } from '#src/shared/lib/domain-effect.ts';
import { requireErasable } from '#src/shared/model/erasure-rule.ts';
import { ErasureSchema } from '#src/shared/model/erasure-view.ts';
import { ERASURE_GRACE } from '#src/shared/model/submission-windows.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';

/**
 * Erases everything the signed-in user has stored: every draft, generation and group, upload, result and preview,
 * favorite, snapshot choice and collection, and the saved key. The records go first, in one atomic batch that deletes
 * nothing while the user has work that started within the grace period (`UserErasure.eraseRecords`), so a submission
 * that could still be paid for and recorded keeps its data, and one that comes after the batch finds no draft to claim.
 * The batch answers whether it found recent work, as its own first statement read it, so a refusal means that nothing
 * was deleted, and the files follow only once the records went. Each step
 * succeeds when repeated, so an erasure that stopped halfway is finished by running it again. Files of work the user
 * starts while the erasure runs may be removed with the rest.
 */
export const eraseUserData = Effect.fn('Erasure.eraseUserData')(function* () {
  const erasure = yield* Erasure;
  const now = yield* DateTime.now;
  const since = DateTime.subtractDuration(now, ERASURE_GRACE);

  const isBlocked = yield* erasure.eraseRecords(since);

  yield* domain(() => {
    return requireErasable(!isBlocked);
  });
  yield* erasure.eraseFiles;

  return ErasureSchema.make({
    erased: true,
  });
});
