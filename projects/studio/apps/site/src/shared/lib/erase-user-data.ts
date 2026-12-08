import { DateTime, Effect } from 'effect';

import { domain } from '#src/shared/lib/domain-effect.ts';
import { ERASURE_GRACE, requireErasable } from '#src/shared/model/erasure-rule.ts';
import { ErasureSchema } from '#src/shared/model/erasure-view.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';

/**
 * Erases everything the signed-in user has stored: every draft, generation and group, upload, result and preview,
 * favorite, snapshot choice and collection, and the saved key. It fences first (`UserErasure.fence`): their drafts are
 * deleted in one statement, and only while nothing they own started within the grace period, so a submission that
 * could still be paid for and recorded refuses the erasure, and none can start afterwards. The records and the files
 * follow, and the whole operation succeeds when repeated, so one that stopped halfway is finished by running it again.
 */
export const eraseUserData = Effect.fn('Erasure.eraseUserData')(function* () {
  const erasure = yield* Erasure;
  const now = yield* DateTime.now;
  const isFenced = yield* erasure.fence(DateTime.subtractDuration(now, ERASURE_GRACE));

  yield* domain(() => {
    return requireErasable(isFenced);
  });
  yield* erasure.eraseRecords;
  yield* erasure.eraseFiles;

  return ErasureSchema.make({
    erased: true,
  });
});
