import { Context, Effect, Layer, type Option, Result } from 'effect';

import type { Composition } from '@/features/drafts/model/composition';
import { Compositions } from '@/features/drafts/model/composition-repository';
import { domain } from '@/shared/lib/domain-effect';
import { NotFoundError } from '@/shared/model/studio-failures';

/**
 * Turns a repository lookup into a Result that fails with NotFoundError when the draft
 * does not exist, so callers can treat a missing draft as a typed failure.
 */
const requireComposition = (value: Option.Option<Composition>): Result.Result<Composition, NotFoundError> => {
  return Result.fromOption(value, () => {
    return NotFoundError.make({ message: 'Composition not found' });
  });
};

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
  static readonly layer = Layer.succeed(DraftAccess, DraftAccess.of({ composition }));
}
