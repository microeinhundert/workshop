import { describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';

import { requireSubmissionPlan } from '#src/features/drafts/model/submission-plan.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { draft } from '#tests/helpers/complete-draft.ts';

describe('Draft submission plan', () => {
  it('requires the missing target before submitting a measured replacement', () => {
    assertFailure(
      requireSubmissionPlan(draft()),
      ValidationError.make({
        message: 'Confirm the target stage before generating',
      }),
    );
  });
});
