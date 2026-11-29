import type { PlannedCase } from '#src/features/plan/model/plan.ts';
import type { CaseResult } from '#src/features/results/model/manifest.ts';
import type { CaseFiles } from '#src/features/run/api/case-files.ts';
import type { Settlement } from '#src/features/run/lib/case-settlement.ts';

/**
 * The manifest entry of a case: what was tested, as the plan states it, with the verdict the case settled on, its
 * explanation and the files saved for it.
 */
export const caseResult = (planned: PlannedCase, settlement: Settlement, files: CaseFiles): CaseResult => {
  return {
    explanation: settlement.explanation,
    id: planned.id,
    screenshot: files.screenshot,
    seededState: planned.seededState,
    steps: planned.steps,
    userStory: planned.userStory,
    usesOneOffBuilder: planned.usesOneOffBuilder,
    verdict: settlement.verdict,
    video: files.video,
  };
};
