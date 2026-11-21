import { Context, DateTime, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, newIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * Shown when a follow-up edit targets a generation that is missing or not finished.
 */
const SELECT_COMPLETED = 'Select a completed generation from this draft';

/**
 * Builds the follow-up service from draft and generation access plus the secure random source for new ids.
 */
const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;
  const drafts = yield* DraftService;
  const generationAccess = yield* GenerationAccess;
  const random = yield* SecureRandom.SecureRandom;

  /**
   * Branches a new child draft that applies the instruction to a completed generation. The child starts from
   * the generation's saved input, whose references are always the originally uploaded photos, so edits never
   * compound artefacts from generated images.
   */
  const edit = Effect.fn('FollowUps.edit')(function* (ref: GenerationRef, instruction: string) {
    yield* draftAccess.composition(ref.draftId);
    const generation = yield* generationAccess.generation(ref, SELECT_COMPLETED);

    const source = yield* domain(() => {
      return generation.requireReadyInput(SELECT_COMPLETED);
    });

    const id = yield* newIdentifier(random);
    const now = yield* DateTime.now;

    const child = yield* domain(() => {
      return Composition.branch({
        id,
        instruction,
        now,
        parent: generation.ref,
        source,
      });
    });

    return yield* drafts.save(child);
  });

  return {
    edit,
  };
});

/**
 * Branches a new draft from a completed generation, starting from its saved input.
 */
export class FollowUpService extends Context.Service<FollowUpService>()('@studio/site/features/generations/lib/follow-up-service/FollowUpService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
