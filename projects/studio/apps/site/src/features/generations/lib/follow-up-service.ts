import { Context, DateTime, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { branchCorrection } from '#src/features/generations/model/correction-branch.ts';
import type { EditRequestSchema } from '#src/features/generations/model/generation-views.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { DraftIdSchema, newId } from '#src/shared/model/identifiers.ts';

/**
 * Shown when a follow-up edit targets a generation that is missing or not finished.
 */
const SELECT_COMPLETED = 'Select a completed generation from this draft';

/**
 * Builds the follow-up service from the draft service and generation access plus the secure random source for new ids.
 */
const make = Effect.gen(function* () {
  const draft = yield* DraftService;
  const generationAccess = yield* GenerationAccess;
  const secureRandom = yield* SecureRandom.SecureRandom;

  /**
   * Branches a new child draft that applies the request's instruction to its completed generation. The child starts from
   * the generation's saved input, whose references are always the originally uploaded photos, so edits never
   * compound artefacts from generated images. An automatic correction keeps the budget of the output it corrects.
   */
  const edit = Effect.fn('FollowUps.edit')(function* (request: typeof EditRequestSchema.Type) {
    const generation = yield* generationAccess.generation(request, SELECT_COMPLETED);

    const source = yield* domain(() => {
      return generation.requireReadyInput(SELECT_COMPLETED);
    });

    const correction = yield* domain(() => {
      return branchCorrection(generation, source, request.purpose);
    });

    const id = yield* newId(DraftIdSchema, secureRandom);
    const now = yield* DateTime.now;

    const child = yield* domain(() => {
      return Composition.requireBranch({
        correction,
        id,
        instruction: request.instruction,
        now,
        parent: generation.ref,
        source,
      });
    });

    return yield* draft.add(child);
  });

  return {
    edit,
  };
});

/**
 * Branches a new draft from a completed generation, starting from its saved input.
 */
export class FollowUpService extends Context.Service<FollowUpService>()('@microeinhundert/studio-site/features/generations/lib/follow-up-service/FollowUpService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
