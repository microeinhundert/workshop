import { Context, Effect, Layer } from 'effect';

import { requireComposition } from '@/features/drafts/lib/guards';
import { Compositions } from '@/features/drafts/model/ports';
import { domain } from '@/shared/lib/effects';

/**
 * Loads a draft by id from the signed-in user's repository and fails with NotFoundError when it does not
 * exist, so use cases only ever operate on drafts that are actually stored.
 */
const composition = Effect.fn('DraftAccess.composition')(function* (id: string) {
  const compositions = yield* Compositions;
  const found = yield* compositions.get(id);

  return yield* domain(() => {
    return requireComposition(found);
  });
});

/**
 * Application service that resolves draft ids to stored compositions.
 */
export class DraftAccess extends Context.Service<DraftAccess, { readonly composition: typeof composition }>()('flux-person-compose-studio/features/drafts/lib/draft-access/DraftAccess') {
  static readonly layer = Layer.succeed(DraftAccess, { composition });
}
