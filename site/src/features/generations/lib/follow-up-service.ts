import { Context, DateTime, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { Composition } from '@/features/drafts/model/composition';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { domain } from '@/shared/lib/domain-effect';
import { encodeGenerationRef, type GenerationRef, newIdentifier } from '@/shared/model/identity';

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
    const parent = yield* encodeGenerationRef(generation.ref);

    const child = yield* domain(() => {
      return Composition.branch({ id, instruction, now, parent, source });
    });

    return yield* drafts.save(child);
  });

  return { edit };
});

/**
 * Branches a new draft from a completed generation, starting from its saved input.
 */
export class FollowUpService extends Context.Service<FollowUpService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/follow-up-service/FollowUpService') {
  static readonly layer = Layer.effect(FollowUpService, make);
}
