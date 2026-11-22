import { Option } from 'effect';

import { CaseIdSchema } from '#src/plan/case-id.ts';
import type { PlannedCase } from '#src/plan/plan.ts';

/**
 * The hand-written case a run without a pull request executes: a user with a finished generation finds it in the
 * gallery and opens it.
 */
export const FIXED_CASE: PlannedCase = {
  bflBehaviour: 'success',
  id: CaseIdSchema.make('completed-generation-in-gallery'),
  scenario: [
    {
      builder: 'completed-generations',
      count: 1,
    },
  ],
  seededState: 'A signed-in user with a connected BFL key and one completed generation.',
  steps: [
    {
      action: 'Open the gallery.',
      expected: 'It shows one generation, marked Ready, with its image.',
    },
    {
      action: 'Open the generation.',
      expected: 'The result page shows the full image.',
    },
  ],
  testPlanItem: Option.none(),
  userStory: 'As a user with a finished generation, I find it in my gallery and open it to see the full image.',
  usesOneOffBuilder: false,
};

/**
 * The hand-written spec of the fixed case, in this package.
 */
export const FIXED_SPEC = 'src/specs/completed-generation-in-gallery.spec.ts';
