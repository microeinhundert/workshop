import { Context, Effect, Layer, type Option, Result } from 'effect';

import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * Turns a repository lookup into a Result that fails with NotFoundError when the draft
 * does not exist, so callers can treat a missing draft as a typed failure.
 */
const requireComposition = (value: Option.Option<Composition>): Result.Result<Composition, NotFoundError> => {
  return Result.fromOption(value, () => {
    return NotFoundError.make({
      message: 'Composition not found',
    });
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
 * Resolves draft ids to stored compositions of the signed-in user.
 */
interface DraftLookup {
  readonly composition: typeof composition;
}

/**
 * Application service that resolves draft ids to stored compositions.
 */
export class DraftAccess extends Context.Service<DraftAccess, DraftLookup>()('@studio/site/features/drafts/lib/draft-access/DraftAccess') {
  static readonly layer = Layer.succeed(
    DraftAccess,
    DraftAccess.of({
      composition,
    }),
  );
}
