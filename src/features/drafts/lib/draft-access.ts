import { Context, Effect, Layer } from 'effect';

import { requireComposition } from '@/features/drafts/lib/guards';
import { Compositions } from '@/features/drafts/model/ports';
import { domain } from '@/shared/lib/effects';

/**
 * Builds the draft access service on top of the composition repository.
 */
const make = Effect.gen(function* () {
  const compositions = yield* Compositions;

  /**
   * Loads a draft by id and fails with NotFoundError when it does not exist, so use cases
   * only ever operate on drafts that are actually stored.
   */
  const composition = Effect.fn('DraftAccess.composition')(function* (id: string) {
    const found = yield* compositions.get(id);

    return yield* domain(() => {
      return requireComposition(found);
    });
  });

  return { composition };
});

/**
 * Application service that resolves draft ids to stored compositions.
 */
export class DraftAccess extends Context.Service<DraftAccess, Effect.Success<typeof make>>()('flux-person-compose-studio/features/drafts/lib/draft-access/DraftAccess') {
  static readonly layer = Layer.effect(DraftAccess, make);
}
