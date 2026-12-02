import { Option } from 'effect';

import { CaseIdSchema } from '#src/features/plan/model/case-id.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';

/**
 * The hand-written case a run without a pull request executes: a user with a finished generation finds its image in
 * the library and opens it in the viewer.
 */
export const FIXED_CASE: PlannedCase = {
  bflBehaviour: 'success',
  id: CaseIdSchema.make('completed-image-in-library'),
  scenario: [
    {
      builder: 'completed-generations',
      count: 1,
    },
  ],
  seededState: 'A signed-in user with a connected BFL key and one completed generation.',
  steps: [
    {
      action: 'Open the library.',
      expected: 'It counts one image and shows its tile with the preview.',
    },
    {
      action: 'Open the image.',
      expected: 'The viewer shows the full image over the library.',
    },
  ],
  testPlanItem: Option.none(),
  userStory: 'As a user with a finished generation, I find its image in my library and open it to see the full image.',
  usesOneOffBuilder: false,
};

/**
 * The hand-written spec of the fixed case, in this package.
 */
export const FIXED_SPEC = 'src/features/authoring/api/specs/completed-image-in-library.spec.ts';
