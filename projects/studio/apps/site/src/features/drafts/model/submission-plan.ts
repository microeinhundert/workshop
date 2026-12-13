import { Result } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import { FinalStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Validates a live draft before a new single or group submission. Repeats and group members use the
 * accepted snapshot directly, even when its questionnaire predates the current catalog.
 */
export const requireSubmissionPlan = (draft: Composition) => {
  return Result.gen(function* () {
    if (draft.held) {
      return yield* Result.fail(
        ValidationError.make({
          message: 'This draft is on hold. Release it only on an explicit render request.',
        }),
      );
    }

    const input = yield* draft.requireGenerationInput();
    const stage = draft.nextStage;

    if (stage !== FinalStageIdSchema.literal) {
      return yield* Result.fail(
        ValidationError.make({
          message: `Confirm the ${stage} stage before generating`,
        }),
      );
    }

    return input;
  });
};
