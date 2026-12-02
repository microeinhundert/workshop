import { Context, Effect, Layer, type Option, Result } from 'effect';

import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of addressing a draft the signed-in user does not have.
 */
const compositionNotFound = () => {
  return NotFoundError.make({
    message: 'Composition not found',
  });
};

/**
 * Turns a repository lookup into a Result that fails with NotFoundError when the draft
 * does not exist, so callers can treat a missing draft as a typed failure.
 */
const requireComposition = (value: Option.Option<Composition>): Result.Result<Composition, NotFoundError> => {
  return Result.fromOption(value, compositionNotFound);
};

/**
 * Fails with NotFoundError unless the draft exists.
 */
const requireExistingDraft = (exists: boolean): Result.Result<void, NotFoundError> => {
  if (!exists) {
    return Result.fail(compositionNotFound());
  }

  return Result.void;
};

/**
 * Loads a draft by id from the signed-in user's repository and fails with NotFoundError when it does not
 * exist, so use cases only ever operate on drafts that are actually stored.
 */
const composition = Effect.fn('DraftAccess.composition')(function* (id: DraftId) {
  const compositions = yield* Compositions;
  const found = yield* compositions.get(id);

  return yield* domain(() => {
    return requireComposition(found);
  });
});

/**
 * Confirms that the signed-in user has a draft, reading none of it, and fails with NotFoundError when they do not; a
 * use case that only addresses a draft's generations checks the draft this way.
 */
const confirm = Effect.fn('DraftAccess.confirm')(function* (id: DraftId) {
  const compositions = yield* Compositions;
  const exists = yield* compositions.has(id);

  return yield* domain(() => {
    return requireExistingDraft(exists);
  });
});

/**
 * Resolves draft ids to stored compositions of the signed-in user, or only confirms that they exist.
 */
interface DraftLookup {
  readonly composition: typeof composition;
  readonly confirm: typeof confirm;
}

/**
 * Application service that resolves draft ids to stored compositions.
 */
export class DraftAccess extends Context.Service<DraftAccess, DraftLookup>()('@microeinhundert/studio-site/features/drafts/lib/draft-access/DraftAccess') {
  static readonly layer = Layer.succeed(
    DraftAccess,
    DraftAccess.of({
      composition,
      confirm,
    }),
  );
}
