import { Option } from 'effect';

import { CaseIdSchema } from '#src/features/plan/model/case-id.ts';
import type { PlannedCase } from '#src/features/plan/model/plan.ts';

/**
 * A planned case of the fixture site: a visitor opens its home page and reads the heading.
 */
export const PLANNED_CASE: PlannedCase = {
  id: CaseIdSchema.make('home-heading'),
  startPath: '/',
  steps: [
    {
      action: 'Open the home page.',
      expected: 'It shows the heading "Clean".',
    },
  ],
  testPlanItem: Option.none(),
  userStory: 'As a visitor, I open the home page and read its heading.',
};
